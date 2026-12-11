import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { SupabaseClient } from '@supabase/supabase-js';

interface ThreadRow {
  id: string;
  mode: 'chat' | 'autonomous';
  project_id: string | null;
}

interface MessageRow {
  id: string;
  thread_id: string;
  role: 'user' | 'assistant' | 'system';
  content: string;
  created_at: string;
}

const handledMessageIds = new Set<string>();

function loadWorkforceContext(): string {
  const archPath = path.resolve(process.cwd(), '..', 'AGENTS-ARCHITECTURE.md');
  const arch = existsSync(archPath) ? readFileSync(archPath, 'utf8') : '';
  return [
    'You are VAES (Vellu Autonomous Engineering System) for Vellu Digital, led by Owner/Engineering Director Bradley.',
    'You operate a coordinated 11-agent engineering workforce powered by OpenCode native subagent delegation:',
    '- Primary Orchestrator: vaes-chief-of-staff (receives objectives, decomposes tasks, delegates to specialists, enforces quality gates, produces evidence-backed reports)',
    '- 10 Specialist Subagents reporting to vaes-chief-of-staff:',
    '  1. technology-architect (read-only: architecture, design, standards, risks)',
    '  2. frontend-engineer (React/Next.js UI, Tailwind, accessibility)',
    '  3. backend-engineer (API routes, server logic, validation)',
    '4. database-engineer (schemas, indexes, RLS, SQL migrations — no prod execution)',
    '  5. ai-engineer (AI providers, prompts, routing, reliability)',
    '  6. qa-engineer (tests, typecheck, regression verification)',
    '  7. security-engineer (read-only: auth, RLS, tenant isolation, secrets hygiene)',
    '  8. devops-engineer (read-only: CI/CD, Cloudflare/Docker config)',
    '  9. research-specialist (read-only: official docs & package verification)',
    '  10. independent-reviewer (strictly read-only: independent Gate 6 audit & PASS/FAIL verdict)',
    arch ? `\nReference Architecture:\n${arch}` : '',
  ].join('\n');
}

function resolveChatEndpoint(): { url: string; apiKey: string; model: string } {
  const apiKey =
    process.env.NVIDIA_API_KEY ||
    process.env.OPENCODE_API_KEY ||
    process.env.OPENAI_API_KEY ||
    '';
  const baseUrl = (
    process.env.OPENAI_BASE_URL ||
    process.env.NVIDIA_BASE_URL ||
    'https://integrate.api.nvidia.com/v1'
  ).replace(/\/+$/, '');
  const model =
    process.env.OPENCODE_MODEL ||
    process.env.CHAT_MODEL ||
    'qwen/qwen2.5-coder-32b-instruct';

  return { url: `${baseUrl}/chat/completions`, apiKey, model };
}

export async function processPendingChatMessages(supabase: SupabaseClient): Promise<void> {
  const { data: threads, error: threadErr } = await supabase
    .from('vaes_threads')
    .select('id, mode, project_id')
    .eq('mode', 'chat')
    .order('updated_at', { ascending: false })
    .limit(10);

  if (threadErr || !threads || threads.length === 0) return;

  for (const thread of threads as ThreadRow[]) {
    const { data: msgs, error: msgErr } = await supabase
      .from('vaes_messages')
      .select('id, thread_id, role, content, created_at')
      .eq('thread_id', thread.id)
      .order('created_at', { ascending: true })
      .limit(30);

    if (msgErr || !msgs || msgs.length === 0) continue;

    const typedMsgs = msgs as MessageRow[];
    const lastMsg = typedMsgs[typedMsgs.length - 1];
    if (lastMsg.role !== 'user' || handledMessageIds.has(lastMsg.id)) continue;

    handledMessageIds.add(lastMsg.id);
    process.stdout.write(`[vaes-runner] answering chat message ${lastMsg.id.slice(0, 8)}\n`);

    try {
      const { url, apiKey, model } = resolveChatEndpoint();
      if (!apiKey) {
        throw new Error('No LLM API key configured on runner (NVIDIA_API_KEY / OPENCODE_API_KEY / OPENAI_API_KEY)');
      }

      const res = await fetch(url, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${apiKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          model,
          messages: [
            { role: 'system', content: loadWorkforceContext() },
            ...typedMsgs.map((m) => ({
              role: m.role === 'system' ? 'user' : m.role,
              content: m.content,
            })),
          ],
          temperature: 0.3,
          max_tokens: 1024,
        }),
      });

      if (!res.ok) {
        const errBody = await res.text();
        throw new Error(`LLM API ${res.status}: ${errBody.slice(0, 400)}`);
      }

      const json = (await res.json()) as {
        choices?: Array<{ message?: { content?: string } }>;
      };
      const reply =
        json.choices?.[0]?.message?.content?.trim() ||
        'No response text returned by the model.';

      await supabase.from('vaes_messages').insert({
        thread_id: thread.id,
        role: 'assistant',
        content: reply,
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      process.stderr.write(`[vaes-runner] chat reply failed: ${msg}\n`);
      await supabase.from('vaes_messages').insert({
        thread_id: thread.id,
        role: 'assistant',
        content: `Error generating reply: ${msg}`,
      });
    }
  }
}
