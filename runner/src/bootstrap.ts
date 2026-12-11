import { SupabaseClient } from '@supabase/supabase-js';

interface ProjectRequestRow {
  id: string;
  user_id: string;
  name: string;
  slug: string;
  framework: 'vinext' | 'opennext' | 'nextjs' | 'node';
  auto_deploy: boolean;
}

async function githubRequest<T>(
  token: string,
  path: string,
  method: 'GET' | 'POST' | 'PUT',
  body?: Record<string, unknown>,
): Promise<T> {
  const res = await fetch(`https://api.github.com${path}`, {
    method,
    headers: {
      Authorization: `Bearer ${token}`,
      Accept: 'application/vnd.github+json',
      'X-GitHub-Api-Version': '2022-11-28',
      'Content-Type': 'application/json',
      'User-Agent': 'vaes-runner',
    },
    body: body ? JSON.stringify(body) : undefined,
  });

  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`GitHub API ${method} ${path} failed (${res.status}): ${errText}`);
  }
  return (await res.json()) as T;
}

async function putRepoFile(
  token: string,
  owner: string,
  repo: string,
  filePath: string,
  content: string,
  message: string,
): Promise<void> {
  await githubRequest(token, `/repos/${owner}/${repo}/contents/${filePath}`, 'PUT', {
    message,
    content: Buffer.from(content, 'utf8').toString('base64'),
  });
}

function buildStarterManifest(slug: string, framework: ProjectRequestRow['framework']) {
  const isNode = framework === 'node';
  return {
    project: slug,
    framework,
    installCommand: 'npm install --prefer-offline --no-audit --no-fund',
    typecheckCommand: 'npx tsc --noEmit',
    buildCommand: 'npm run build',
    deployCommand: isNode ? 'echo "Node service built"' : 'npx wrangler deploy --keep-vars',
    defaultBranch: 'main',
    protectedPaths: ['wrangler.jsonc', '.env*'],
    keepVarsOnDeploy: !isNode,
  };
}

export async function processQueuedProjectRequests(
  supabase: SupabaseClient,
  githubToken: string,
): Promise<void> {
  const { data: requests, error } = await supabase
    .from('vaes_project_requests')
    .select('*')
    .eq('status', 'queued')
    .order('created_at', { ascending: true })
    .limit(5);

  if (error || !requests || requests.length === 0) return;

  for (const req of requests as ProjectRequestRow[]) {
    process.stdout.write(`[vaes-runner] bootstrapping project "${req.slug}" (${req.framework})\n`);
    await supabase
      .from('vaes_project_requests')
      .update({ status: 'creating' })
      .eq('id', req.id);

    try {
      if (!githubToken) {
        throw new Error('GITHUB_TOKEN is missing on runner');
      }

      const repo = await githubRequest<{
        clone_url: string;
        owner: { login: string };
        name: string;
      }>(githubToken, '/user/repos', 'POST', {
        name: req.slug,
        description: `${req.name} — managed by VAES Control Plane`,
        private: true,
        auto_init: true,
      });

      const owner = repo.owner.login;
      const manifest = buildStarterManifest(req.slug, req.framework);

      await putRepoFile(
        githubToken,
        owner,
        repo.name,
        'vaes.config.json',
        JSON.stringify(manifest, null, 2) + '\n',
        'chore(vaes): initialize vaes.config.json manifest',
      );

      if (req.framework === 'vinext') {
        await putRepoFile(
          githubToken,
          owner,
          repo.name,
          'package.json',
          JSON.stringify(
            {
              name: req.slug,
              version: '0.1.0',
              private: true,
              scripts: {
                dev: 'vinext dev',
                build: 'vinext build',
                start: 'vinext start',
                typecheck: 'tsc --noEmit',
              },
              dependencies: {
                next: '^15.2.0',
                react: '^19.0.0',
                'react-dom': '^19.0.0',
                vinext: 'latest',
                vite: '^6.0.0',
                '@supabase/supabase-js': '^2.49.0',
                '@supabase/ssr': '^0.5.2',
                'lucide-react': '^0.475.0',
              },
              devDependencies: {
                tailwindcss: '^4.0.0',
                '@tailwindcss/postcss': '^4.0.0',
                postcss: '^8.5.0',
                typescript: '^5.7.0',
                '@types/node': '^22.0.0',
                '@types/react': '^19.0.0',
                '@types/react-dom': '^19.0.0',
              },
            },
            null,
            2,
          ) + '\n',
          'chore(vaes): add vinext starter package.json',
        );

        await putRepoFile(
          githubToken,
          owner,
          repo.name,
          'vite.config.ts',
          `import { defineConfig } from 'vite';\nimport vinext from 'vinext';\n\nexport default defineConfig({\n  plugins: [vinext()],\n});\n`,
          'chore(vaes): add vinext vite.config.ts',
        );

        await putRepoFile(
          githubToken,
          owner,
          repo.name,
          'tsconfig.json',
          JSON.stringify(
            {
              compilerOptions: {
                target: 'ES2022',
                lib: ['dom', 'dom.iterable', 'esnext'],
                allowJs: true,
                skipLibCheck: true,
                strict: true,
                noEmit: true,
                esModuleInterop: true,
                module: 'esnext',
                moduleResolution: 'bundler',
                resolveJsonModule: true,
                isolatedModules: true,
                jsx: 'preserve',
                incremental: true,
                paths: { '@/*': ['./src/*'] },
              },
              include: ['**/*.ts', '**/*.tsx'],
              exclude: ['node_modules'],
            },
            null,
            2,
          ) + '\n',
          'chore(vaes): add Next.js/vinext tsconfig.json',
        );
      } else {
        await putRepoFile(
          githubToken,
          owner,
          repo.name,
          'package.json',
          JSON.stringify(
            {
              name: req.slug,
              version: '0.1.0',
              private: true,
              scripts: {
                build: 'tsc',
                typecheck: 'tsc --noEmit',
              },
              devDependencies: {
                typescript: '^5.7.0',
                '@types/node': '^22.0.0',
              },
            },
            null,
            2,
          ) + '\n',
          'chore(vaes): add starter package.json',
        );

        await putRepoFile(
          githubToken,
          owner,
          repo.name,
          'tsconfig.json',
          JSON.stringify(
            {
              compilerOptions: {
                target: 'ES2022',
                module: 'NodeNext',
                moduleResolution: 'NodeNext',
                outDir: 'dist',
                rootDir: 'src',
                strict: true,
                skipLibCheck: true,
              },
              include: ['src/**/*'],
            },
            null,
            2,
          ) + '\n',
          'chore(vaes): add starter tsconfig.json',
        );

        await putRepoFile(
          githubToken,
          owner,
          repo.name,
          'src/index.ts',
          `export const project = '${req.slug}';\n`,
          'chore(vaes): add starter entrypoint',
        );
      }

      const { data: insertedProject, error: projErr } = await supabase
        .from('vaes_projects')
        .insert({
          slug: req.slug,
          name: req.name,
          repo_url: repo.clone_url,
          default_branch: 'main',
          framework: req.framework,
          auto_deploy: req.auto_deploy,
        })
        .select()
        .single();

      if (projErr || !insertedProject) {
        throw new Error(projErr?.message || 'Failed to register project in vaes_projects');
      }

      await supabase
        .from('vaes_project_requests')
        .update({ status: 'completed', project_id: insertedProject.id })
        .eq('id', req.id);

      process.stdout.write(`[vaes-runner] project "${req.slug}" ready (${repo.clone_url})\n`);
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      process.stderr.write(`[vaes-runner] bootstrap failed for "${req.slug}": ${msg}\n`);
      await supabase
        .from('vaes_project_requests')
        .update({ status: 'failed', error_summary: msg.slice(0, 1000) })
        .eq('id', req.id);
    }
  }
}

