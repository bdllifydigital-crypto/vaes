import path from 'node:path';
/**
 * VAES Headless Runner — Oracle Cloud Ubuntu VPS Worker
 *
 * Autonomous job loop:
 *   1. Polls Supabase (service_role) for vaes_runs where status = 'queued'
 *   2. Clones/pulls the target repo into VAES_WORKSPACE_ROOT/<slug>
 *   3. Loads vaes.config.json + /standards/ rules into the OpenCode prompt
 *   4. Runs OpenCode headlessly
 *   5. Runs verification gates (typecheck, test, build); on failure feeds
 *      stderr back into OpenCode up to 3 self-heal attempts
 *   6. Commits & pushes to defaultBranch (never touches protectedPaths)
 *   7. Appends --keep-vars to Wrangler deploys, runs deployCommand
 *   8. Streams live log chunks to vaes_run_logs
 *
 * This is a scaffold: wire the OpenCode CLI invocation and Supabase Realtime
 * subscription to your environment before running production workloads.
 */

import { createClient, SupabaseClient } from '@supabase/supabase-js';
import simpleGit, { SimpleGit } from 'simple-git';
import {
  execFileSync,
  spawn,
  type ChildProcess,
} from 'node:child_process';
import {
  mkdirSync,
  existsSync,
  cpSync,
  readFileSync,
  writeFileSync,
  rmSync,
} from 'node:fs';
import { join, basename, extname } from 'node:path';
import { processQueuedProjectRequests } from './bootstrap.js';
import { processPendingChatMessages } from './chat.js';


function seedTemplateNodeModules(targetDir: string, onLog?: (line: string) => void): void {
  const cacheModules = '/opt/vaes-template-cache/node_modules';
  const targetModules = path.join(targetDir, 'node_modules');
  if (existsSync(cacheModules) && !existsSync(targetModules) && existsSync(path.join(targetDir, 'package.json'))) {
    onLog?.('[runner] Seeding pre-cached node_modules from /opt/vaes-template-cache...');
    cpSync(cacheModules, targetModules, { recursive: true });
  }
}

function ensureWorkforceAgents(targetDir: string): void {
  const srcAgents = path.resolve(process.cwd(), '..', '.opencode', 'agents');
  const destAgents = path.join(targetDir, '.opencode', 'agents');
  if (existsSync(srcAgents) && !existsSync(destAgents)) {
    mkdirSync(destAgents, { recursive: true });
    cpSync(srcAgents, destAgents, { recursive: true });
  }
  const srcArch = path.resolve(process.cwd(), '..', 'AGENTS-ARCHITECTURE.md');
  const destArch = path.join(targetDir, 'AGENTS-ARCHITECTURE.md');
  if (existsSync(srcArch) && !existsSync(destArch)) {
    cpSync(srcArch, destArch);
  }
}

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export interface VaesConfig {
  project: string;
  framework: 'vinext' | 'opennext' | 'nextjs' | 'node';
  installCommand?: string;
  typecheckCommand?: string;
  testCommand?: string;
  buildCommand?: string;
  deployCommand?: string;
  defaultBranch?: string;
  protectedPaths?: string[];
  keepVarsOnDeploy?: boolean;
}

export interface ProjectRecord {
  id: string;
  slug: string;
  name: string;
  repoUrl: string;
  defaultBranch: string;
  framework: string;
  autoDeploy: boolean;
}

export interface RunRecord {
  id: string;
  threadId: string;
  projectId: string;
  status: string;
  prompt: string;
  commitHash?: string | null;
  deployUrl?: string | null;
  errorSummary?: string | null;
  attemptCount: number;
}

export interface LogChunk {
  runId: string;
  stream: 'stdout' | 'stderr' | 'agent' | 'gate';
  chunk: string;
}

// ---------------------------------------------------------------------------
// Environment
// ---------------------------------------------------------------------------

function requiredEnv(name: string): string {
  const value = process.env[name];
  if (!value) {
    throw new Error(`Missing required environment variable: ${name}`);
  }
  return value;
}

const SUPABASE_URL = requiredEnv('SUPABASE_URL');
const SUPABASE_SERVICE_ROLE_KEY = requiredEnv('SUPABASE_SERVICE_ROLE_KEY');
const WORKSPACE_ROOT = process.env.VAES_WORKSPACE_ROOT ?? '/opt/vaes/workspaces';
const GITHUB_TOKEN = process.env.GITHUB_TOKEN ?? '';
const WRANGLER_API_TOKEN = process.env.WRANGLER_API_TOKEN ?? '';
const POLL_INTERVAL_MS = Number(process.env.VAES_POLL_INTERVAL_MS ?? '5000');
const MAX_SELF_HEAL_ATTEMPTS = 3;

// ---------------------------------------------------------------------------
// Supabase client (service_role — runner full access, server-side only)
// ---------------------------------------------------------------------------

const supabase: SupabaseClient = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, {
  auth: { persistSession: false, autoRefreshToken: false },
});

// ---------------------------------------------------------------------------
// Logging (streams to vaes_run_logs + console)
// ---------------------------------------------------------------------------

async function appendLog(runId: string, stream: LogChunk['stream'], chunk: string): Promise<void> {
  const trimmed = chunk.slice(0, 10_000); // guard against oversized chunks
  const { error } = await supabase.from('vaes_run_logs').insert([
    { run_id: runId, stream, chunk: trimmed },
  ]);
  if (error) {
    process.stderr.write(`[vaes-runner] failed to append log for run ${runId}: ${error.message}\n`);
  }
  process.stdout.write(`[run:${runId.slice(0, 8)}][${stream}] ${trimmed}`);
}

function logStream(
  runId: string,
  stream: LogChunk['stream'],
  proc: ChildProcess,
): void {
  const onData = (data: Buffer | string) => {
    const text = data.toString();
    void appendLog(runId, stream, text);
  };
  proc.stdout?.on('data', (d) => onData(d));
  proc.stderr?.on('data', (d) => onData(d));
}

// ---------------------------------------------------------------------------
// Git helpers
// ---------------------------------------------------------------------------

function repoDir(slug: string): string {
  return join(WORKSPACE_ROOT, slug);
}

function gitFor(dir: string): SimpleGit {
  return simpleGit(dir);
}

function envWithGit(): NodeJS.ProcessEnv {
  return {
    ...process.env,
    ...(GITHUB_TOKEN ? { GITHUB_TOKEN } : {}),
    ...(WRANGLER_API_TOKEN ? { WRANGLER_API_TOKEN } : {}),
    GIT_TERMINAL_PROMPT: '0',
  };
}

async function ensureWorkspace(slug: string): Promise<void> {
  mkdirSync(WORKSPACE_ROOT, { recursive: true });
}

async function cloneOrPull(project: ProjectRecord): Promise<string> {
  const dir = repoDir(project.slug);
  await ensureWorkspace(project.slug);

  const urlWithAuth = insertAuthIntoUrl(project.repoUrl, GITHUB_TOKEN);

  if (!existsSync(join(dir, '.git'))) {
    rmSync(dir, { recursive: true, force: true });
    await simpleGit(WORKSPACE_ROOT).clone(urlWithAuth, dir);
  }

  const git = gitFor(dir);
  await git.fetch(['origin', project.defaultBranch]);
  await git.checkout(project.defaultBranch);
  await git.pull('origin', project.defaultBranch);

  return dir;
}

function insertAuthIntoUrl(repoUrl: string, token: string): string {
  if (!token) return repoUrl;
  try {
    const url = new URL(repoUrl);
    if (url.protocol.startsWith('http')) {
      url.username = 'x-access-token';
      url.password = token;
      return url.toString();
    }
  } catch {
    // not a URL; return as-is
  }
  return repoUrl;
}

function isProtectedPath(changePath: string, protectedPaths: string[]): boolean {
  return protectedPaths.some((pattern) => {
    if (pattern.includes('*')) {
      const prefix = pattern.replace(/\*+$/, '');
      return changePath.startsWith(prefix);
    }
    return changePath === pattern || changePath.startsWith(`${pattern}/`);
  });
}

// ---------------------------------------------------------------------------
// vaes.config.json loader
// ---------------------------------------------------------------------------

function loadVaesConfig(dir: string): VaesConfig {
  const path = join(dir, 'vaes.config.json');
  if (!existsSync(path)) {
    throw new Error(`vaes.config.json not found in ${dir}`);
  }
  const raw = readFileSync(path, 'utf8');
  const config = JSON.parse(raw) as VaesConfig;
  // Apply defaults
  return {
    installCommand: 'npm install',
    typecheckCommand: 'npx tsc --noEmit',
    buildCommand: 'npm run build',
    deployCommand: 'npx wrangler deploy --keep-vars',
    defaultBranch: 'main',
    protectedPaths: ['wrangler.jsonc', '.env*'],
    keepVarsOnDeploy: true,
    ...config,
  };
}

// ---------------------------------------------------------------------------
// OpenCode headless execution
// ---------------------------------------------------------------------------

interface OpenCodeResult {
  ok: boolean;
  output: string;
}

/**
 * Runs OpenCode headlessly against the target repo with the VAES prompt.
 * Replace the `opencode` CLI invocation with your installed OpenCode binary.
 */
async function runOpenCodeHeadless(
  dir: string,
  prompt: string,
  config: VaesConfig,
  runId: string,
): Promise<OpenCodeResult> {
  const standardsPrompt = buildStandardsPrompt(config);
  const fullPrompt = `${standardsPrompt}\n\nTARGET REPO: ${dir}\n\nOBJECTIVE:\n${prompt}`;

  ensureWorkforceAgents(dir);
  const args = [
    'run',
    '--agent',
    'vaes-chief-of-staff',
    '--auto',
    '--format',
    'default',
    fullPrompt,
  ];

  return runCommand('opencode', args, dir, runId, 'agent');
}

function buildStandardsPrompt(config: VaesConfig): string {
  return `You are the VAES autonomous engineer operating on a managed target repo.
Framework: ${config.framework}
Default branch: ${config.defaultBranch ?? 'main'}
Protected paths (never modify): ${(config.protectedPaths ?? []).join(', ')}

Rules:
- Implement the requested objective in the target repo.
- Do NOT modify protected paths (wrangler.jsonc secrets, .env* files).
- Do not commit secrets or credentials.
- Keep changes scoped to the objective.
- Leave the repo in a buildable, typecheck-clean state.
`;
}

// ---------------------------------------------------------------------------
// Command execution helper
// ---------------------------------------------------------------------------

function runCommand(
  command: string,
  args: string[],
  cwd: string,
  runId: string,
  stream: LogChunk['stream'] = 'stdout',
): Promise<OpenCodeResult> {
  return new Promise((resolve, reject) => {
    const proc = spawn(command, args, {
      cwd,
      env: envWithGit(),
      stdio: ['pipe', 'pipe', 'pipe'],
    });
    logStream(runId, stream, proc);
    let stdout = '';
    let stderr = '';
    proc.stdout?.on('data', (d) => { stdout += d.toString(); });
    proc.stderr?.on('data', (d) => { stderr += d.toString(); });
    proc.on('close', (code) => {
      if (code === 0) {
        resolve({ ok: true, output: stdout });
      } else {
        reject(new Error(`Command failed (exit ${code}): ${command} ${args.join(' ')}\nSTDERR:\n${stderr}`));
      }
    });
    proc.on('error', (err) => {
      reject(new Error(`Command error: ${command} ${args.join(' ')} — ${err.message}`));
    });
  });
}

function runCommandSync(
  command: string,
  args: string[],
  cwd: string,
): { ok: boolean; output: string; stderr: string } {
  try {
    const output = execFileSync(command, args, {
      cwd,
      env: envWithGit(),
      encoding: 'utf8',
      maxBuffer: 50 * 1024 * 1024,
    });
    return { ok: true, output, stderr: '' };
  } catch (err) {
    const execErr = err as { stdout?: string | Buffer; stderr?: string | Buffer; message: string };
    return {
      ok: false,
      output: execErr.stdout ? execErr.stdout.toString() : '',
      stderr: execErr.stderr ? execErr.stderr.toString() : execErr.message,
    };
  }
}

// ---------------------------------------------------------------------------
// Verification gates + self-heal
// ---------------------------------------------------------------------------

interface GateResult {
  passed: boolean;
  stderr: string;
}

async function runGate(
  name: string,
  command: string | undefined,
  dir: string,
  runId: string,
): Promise<GateResult> {
  if (!command) {
    await appendLog(runId, 'gate', `[gate:${name}] skipped (no command configured)\n`);
    return { passed: true, stderr: '' };
  }
  await appendLog(runId, 'gate', `[gate:${name}] running: ${command}\n`);
  const [bin, ...rest] = command.split(/\s+/);
  const result = runCommandSync(bin, rest, dir);
  if (result.ok) {
    await appendLog(runId, 'gate', `[gate:${name}] passed\n`);
    return { passed: true, stderr: '' };
  }
  await appendLog(runId, 'gate', `[gate:${name}] FAILED\n${result.stderr}\n`);
  return { passed: false, stderr: result.stderr };
}

async function runVerificationGates(
  dir: string,
  config: VaesConfig,
  runId: string,
): Promise<{ passed: boolean; lastStderr: string }> {
  const gates = [
    { name: 'typecheck', command: config.typecheckCommand },
    { name: 'test', command: config.testCommand },
    { name: 'build', command: config.buildCommand },
  ];

  let lastStderr = '';
  for (const gate of gates) {
    const result = await runGate(gate.name, gate.command, dir, runId);
    if (!result.passed) {
      lastStderr = result.stderr;
      return { passed: false, lastStderr };
    }
  }
  return { passed: true, lastStderr: '' };
}

async function selfHealLoop(
  dir: string,
  config: VaesConfig,
  prompt: string,
  runId: string,
): Promise<{ healed: boolean; finalStderr: string }> {
  let attempts = 0;
  let currentPrompt = prompt;

  while (attempts < MAX_SELF_HEAL_ATTEMPTS) {
    attempts += 1;
    await appendLog(runId, 'agent', `[self-heal attempt ${attempts}/${MAX_SELF_HEAL_ATTEMPTS}]\n`);

    const gates = await runVerificationGates(dir, config, runId);
    if (gates.passed) {
      await appendLog(runId, 'agent', '[self-heal] gates passed\n');
      return { healed: true, finalStderr: '' };
    }

    const feedbackPrompt = `${currentPrompt}\n\nThe previous attempt failed verification gates.\nSTDERR from failing gate:\n${gates.lastStderr}\n\nFix the code so all gates pass, then stop. Do not modify protected paths.`;
    currentPrompt = feedbackPrompt;

    const openCodeResult = await runOpenCodeHeadless(dir, feedbackPrompt, config, runId);
    if (!openCodeResult.ok) {
      await appendLog(runId, 'stderr', `[opencode] headless run failed on attempt ${attempts}: ${openCodeResult.output}\n`);
    }
  }

  // Final gate check after exhausting self-heal
  const gates = await runVerificationGates(dir, config, runId);
  return { healed: gates.passed, finalStderr: gates.lastStderr };
}

// ---------------------------------------------------------------------------
// Commit, push, deploy
// ---------------------------------------------------------------------------

async function commitAndPush(
  dir: string,
  project: ProjectRecord,
  config: VaesConfig,
  runId: string,
): Promise<string> {
  const git = gitFor(dir);

  // Safety: verify no protected paths are staged/modified
  const status = await git.status();
  const protectedPaths = config.protectedPaths ?? [];
  const protectedChanges = status.modified.filter((p) => isProtectedPath(p, protectedPaths));
  if (protectedChanges.length > 0) {
    throw new Error(
      `Refusing to commit: protected paths modified: ${protectedChanges.join(', ')}`,
    );
  }

  const hasChanges =
    status.modified.length > 0 ||
    status.created.length > 0 ||
    status.deleted.length > 0 ||
    status.renamed.length > 0;

  if (!hasChanges) {
    await appendLog(runId, 'agent', '[deploy] no changes to commit\n');
    const rev = await git.revparse(['HEAD']);
    return rev;
  }

  await git.add('.');
  const commitMessage = `chore(vaes): autonomous run ${runId.slice(0, 8)}\n\nImplemented via VAES control plane.`;
  await git.commit(commitMessage);

  const branch = config.defaultBranch ?? 'main';
  await git.push('origin', branch);

  await appendLog(runId, 'agent', `[deploy] committed & pushed to ${branch}\n`);

  const rev = await git.revparse(['HEAD']);
  return rev;
}

function appendKeepVars(deployCommand: string, config: VaesConfig): string {
  if (!config.keepVarsOnDeploy) return deployCommand;
  if (deployCommand.includes('--keep-vars')) return deployCommand;
  return `${deployCommand} --keep-vars`.trim();
}

async function runDeploy(
  dir: string,
  config: VaesConfig,
  runId: string,
): Promise<string | null> {
  if (!config.deployCommand) {
    await appendLog(runId, 'gate', '[deploy] no deployCommand configured, skipping\n');
    return null;
  }

  const command = appendKeepVars(config.deployCommand, config);
  await appendLog(runId, 'gate', `[deploy] running: ${command}\n`);

  const [bin, ...rest] = command.split(/\s+/);
  const result = runCommandSync(bin, rest, dir);

  if (!result.ok) {
    await appendLog(runId, 'stderr', `[deploy] FAILED\n${result.stderr}\n`);
    return null;
  }

  await appendLog(runId, 'gate', `[deploy] completed\n`);
  // Best-effort: capture a deploy URL from output if present
  const urlMatch = result.output.match(/https?:\/\/[^\s]+/);
  return urlMatch ? urlMatch[0] : null;
}

// ---------------------------------------------------------------------------
// Run lifecycle helpers
// ---------------------------------------------------------------------------

async function setRunStatus(runId: string, status: string, updates?: Record<string, unknown>): Promise<void> {
  const payload: Record<string, unknown> = { status };
  if (updates) Object.assign(payload, updates);
  const { error } = await supabase.from('vaes_runs').update(payload).eq('id', runId);
  if (error) {
    process.stderr.write(`[vaes-runner] failed to update run ${runId}: ${error.message}\n`);
  }
}

async function fetchQueuedRuns(): Promise<Array<RunRecord & { project: ProjectRecord }>> {
  const { data: runs, error } = await supabase
    .from('vaes_runs')
    .select('*, project:vaes_projects(*)')
    .eq('status', 'queued')
    .order('created_at', { ascending: true })
    .limit(10);

  if (error) {
    process.stderr.write(`[vaes-runner] failed to fetch queued runs: ${error.message}\n`);
    return [];
  }

  return (runs ?? []).map((run) => {
    const projectRaw = run.project as Record<string, unknown>;
    const project: ProjectRecord = {
      id: String(projectRaw.id ?? ''),
      slug: String(projectRaw.slug ?? ''),
      name: String(projectRaw.name ?? ''),
      repoUrl: String(projectRaw.repo_url ?? ''),
      defaultBranch: String(projectRaw.default_branch ?? 'main'),
      framework: String(projectRaw.framework ?? 'node'),
      autoDeploy: Boolean(projectRaw.auto_deploy ?? true),
    };
    return {
      id: run.id,
      threadId: run.thread_id,
      projectId: run.project_id,
      status: run.status,
      prompt: run.prompt,
      commitHash: run.commit_hash ?? null,
      deployUrl: run.deploy_url ?? null,
      errorSummary: run.error_summary ?? null,
      attemptCount: run.attempt_count ?? 1,
      project,
    };
  });
}

// ---------------------------------------------------------------------------
// Main job loop
// ---------------------------------------------------------------------------

async function processRun(run: RunRecord & { project: ProjectRecord }): Promise<void> {
  const runId = run.id;
  await appendLog(runId, 'agent', `[run] starting run ${runId} for project ${run.project.slug}\n`);

  await setRunStatus(runId, 'cloning', { started_at: new Date().toISOString() });

  let dir: string;
  try {
    dir = await cloneOrPull(run.project);
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    await appendLog(runId, 'stderr', `[run] clone/pull failed: ${message}\n`);
    await setRunStatus(runId, 'failed', { error_summary: message, finished_at: new Date().toISOString() });
    return;
  }

  let config: VaesConfig;
  try {
    config = loadVaesConfig(dir);
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    await appendLog(runId, 'stderr', `[run] load vaes.config.json failed: ${message}\n`);
    await setRunStatus(runId, 'failed', { error_summary: message, finished_at: new Date().toISOString() });
    return;
  }

  await setRunStatus(runId, 'coding');

  // Install dependencies using pre-cached compute modules + strict offline check
  if (config.installCommand) {
    seedTemplateNodeModules(dir, (line) => {
      void appendLog(runId, 'agent', `${line}\n`);
    });

    const isNpmInstall = config.installCommand.trim().startsWith('npm install');
    const effectiveCmd = isNpmInstall
      ? 'npm install --offline --no-audit --no-fund'
      : config.installCommand;

    await appendLog(runId, 'agent', `[run] installing (offline cache): ${effectiveCmd}\n`);
    const [bin, ...rest] = effectiveCmd.split(/\s+/);
    const installResult = await runCommand(
      bin,
      rest,
      dir,
      (line) => {
        void appendLog(runId, 'agent', `${line}\n`);
      },
      5 * 60 * 1000,
      async () => {
        const { data } = await supabase.from('vaes_runs').select('status').eq('id', runId).single();
        return data?.status === 'cancelled';
      },
    );

    if (!installResult.ok) {
      const missingMatch = installResult.output.match(/ENOTCACHED[^\r\n]*/g)?.join(' | ');
      const message = missingMatch
        ? `NOTIFICATION: Uncached dependency requires download (${missingMatch})`
        : `install failed: ${installResult.output.slice(-800)}`;
      await appendLog(runId, 'stderr', `[run] ${message}\n`);
      await setRunStatus(runId, 'failed', { error_summary: message, finished_at: new Date().toISOString() });
      return;
    }
  }

  // Run OpenCode headlessly to implement the objective
  const openCodeResult = await runOpenCodeHeadless(dir, run.prompt, config, runId);
  if (!openCodeResult.ok) {
    await appendLog(runId, 'stderr', `[run] OpenCode headless failed: ${openCodeResult.output}\n`);
  }

  // Self-heal through verification gates
  await setRunStatus(runId, 'verifying');
  const healed = await selfHealLoop(dir, config, run.prompt, runId);

  if (!healed.healed) {
    const message = `verification gates failed after ${MAX_SELF_HEAL_ATTEMPTS} self-heal attempts: ${healed.finalStderr.slice(0, 2000)}`;
    await appendLog(runId, 'stderr', `[run] ${message}\n`);
    await setRunStatus(runId, 'failed', { error_summary: message, finished_at: new Date().toISOString() });
    return;
  }

  await setRunStatus(runId, 'pushing');

  let commitHash: string | null = null;
  try {
    commitHash = await commitAndPush(dir, run.project, config, runId);
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    await appendLog(runId, 'stderr', `[run] commit/push failed: ${message}\n`);
    await setRunStatus(runId, 'failed', { error_summary: message, finished_at: new Date().toISOString() });
    return;
  }

  await setRunStatus(runId, 'deploying', { commit_hash: commitHash });

  let deployUrl: string | null = null;
  if (run.project.autoDeploy && config.deployCommand) {
    deployUrl = await runDeploy(dir, config, runId);
  }

  await setRunStatus(runId, deployUrl ? 'completed' : 'completed', {
    commit_hash: commitHash ?? undefined,
    deploy_url: deployUrl ?? undefined,
    finished_at: new Date().toISOString(),
  });

  await appendLog(runId, 'agent', `[run] run ${runId} completed. commit=${commitHash} deploy=${deployUrl ?? 'n/a'}\n`);
}

async function main(): Promise<void> {
  process.stdout.write('[vaes-runner] starting headless worker loop\n');

  let running = true;
  const signals: NodeJS.Signals[] = ['SIGINT', 'SIGTERM'];
  for (const sig of signals) {
    process.on(sig as NodeJS.Signals, () => {
      process.stdout.write(`[vaes-runner] received ${sig}, shutting down\n`);
      running = false;
    });
  }

  while (running) {
    try {
      await processQueuedProjectRequests(supabase, GITHUB_TOKEN);
      await processPendingChatMessages(supabase);
      const runs = await fetchQueuedRuns();
      if (runs.length === 0) {
        await new Promise((resolve) => setTimeout(resolve, POLL_INTERVAL_MS));
        continue;
      }

      for (const run of runs) {
        if (!running) break;
        await processRun(run);
      }
    } catch (err) {
      process.stderr.write(`[vaes-runner] loop error: ${err instanceof Error ? err.message : String(err)}\n`);
      await new Promise((resolve) => setTimeout(resolve, POLL_INTERVAL_MS));
    }
  }

  process.stdout.write('[vaes-runner] stopped\n');
}

void main();













