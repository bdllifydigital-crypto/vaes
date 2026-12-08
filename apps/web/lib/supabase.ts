import { createBrowserClient, isBrowser, createServerClient } from '@supabase/ssr';
import { cookies } from 'next/headers';

export async function createClient() {
  if (isBrowser()) {
    return createBrowserClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    );
  }
  const cookieStore = await cookies();
  return createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() {
          return cookieStore.getAll();
        },
        setAll(cookiesToSet) {
          try {
            cookiesToSet.forEach(({ name, value, options }) =>
              cookieStore.set(name, value, options),
            );
          } catch {
            // The `setAll` method was called from a Server Component.
          }
        },
      },
    },
  );
}

export interface VaesProject {
  id: string;
  slug: string;
  name: string;
  repo_url: string;
  default_branch: string;
  framework: string;
  auto_deploy: boolean;
  created_at: string;
}

export interface VaesThread {
  id: string;
  project_id: string;
  user_id: string;
  title: string | null;
  mode: 'chat' | 'autonomous';
  created_at: string;
  updated_at: string;
}

export interface VaesMessage {
  id: string;
  thread_id: string;
  role: 'user' | 'assistant' | 'system';
  content: string;
  run_id: string | null;
  created_at: string;
}

export interface VaesRun {
  id: string;
  thread_id: string;
  project_id: string;
  status:
    | 'queued'
    | 'cloning'
    | 'coding'
    | 'verifying'
    | 'pushing'
    | 'deploying'
    | 'completed'
    | 'failed'
    | 'cancelled';
  prompt: string;
  commit_hash: string | null;
  deploy_url: string | null;
  error_summary: string | null;
  attempt_count: number;
  started_at: string | null;
  finished_at: string | null;
  created_at: string;
}

export interface VaesRunLog {
  id: number;
  run_id: string;
  stream: 'stdout' | 'stderr' | 'agent' | 'gate';
  chunk: string;
  created_at: string;
}
