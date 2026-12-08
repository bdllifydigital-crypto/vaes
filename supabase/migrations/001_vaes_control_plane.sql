-- VAES Control Plane Schema — Migration 001
--
-- Creates the tables for the VAES control plane and mobile PWA chat UI:
--   vaes_projects, vaes_threads, vaes_runs, vaes_messages, vaes_run_logs
--
-- Strict RLS policies lock every user-scoped table to the authenticated owner
-- (auth.uid() = user_id). The service_role (Oracle VPS runner) has full access.
--
-- Idempotent: safe to re-run on an existing database.
-- Run this migration against the Supabase project powering vaes.velludigital.com.
-- Do NOT run against production target-repo databases.

-- ============================================================================
-- Extensions
-- ============================================================================
create extension if not exists pgcrypto;

-- ============================================================================
-- public.vaes_projects
-- ============================================================================
create table if not exists public.vaes_projects (
  id uuid primary key default gen_random_uuid(),
  slug text unique not null,
  name text not null,
  repo_url text not null,
  default_branch text default 'main' not null,
  framework text not null,
  auto_deploy boolean default true not null,
  created_at timestamptz default now() not null
);

-- ============================================================================
-- public.vaes_threads
-- ============================================================================
create table if not exists public.vaes_threads (
  id uuid primary key default gen_random_uuid(),
  project_id uuid references public.vaes_projects(id) on delete cascade,
  user_id uuid not null,
  title text,
  mode text check (mode in ('chat', 'autonomous')) default 'autonomous' not null,
  created_at timestamptz default now() not null,
  updated_at timestamptz default now() not null
);

-- ============================================================================
-- public.vaes_runs
--   (created BEFORE vaes_messages because vaes_messages.run_id references it)
-- ============================================================================
create table if not exists public.vaes_runs (
  id uuid primary key default gen_random_uuid(),
  thread_id uuid references public.vaes_threads(id) on delete cascade,
  project_id uuid references public.vaes_projects(id) on delete cascade,
  status text check (status in (
    'queued', 'cloning', 'coding', 'verifying', 'pushing',
    'deploying', 'completed', 'failed', 'cancelled'
  )) default 'queued' not null,
  prompt text not null,
  commit_hash text,
  deploy_url text,
  error_summary text,
  attempt_count int default 1 not null,
  started_at timestamptz,
  finished_at timestamptz,
  created_at timestamptz default now() not null
);

-- ============================================================================
-- public.vaes_messages
-- ============================================================================
create table if not exists public.vaes_messages (
  id uuid primary key default gen_random_uuid(),
  thread_id uuid references public.vaes_threads(id) on delete cascade,
  role text check (role in ('user', 'assistant', 'system')) not null,
  content text not null,
  run_id uuid references public.vaes_runs(id) on delete set null,
  created_at timestamptz default now() not null
);

-- ============================================================================
-- public.vaes_run_logs
-- ============================================================================
create table if not exists public.vaes_run_logs (
  id bigserial primary key,
  run_id uuid references public.vaes_runs(id) on delete cascade,
  stream text check (stream in ('stdout', 'stderr', 'agent', 'gate')) not null,
  chunk text not null,
  created_at timestamptz default now() not null
);

-- ============================================================================
-- Indexes (idempotent)
-- ============================================================================
create index if not exists idx_vaes_threads_project_id on public.vaes_threads(project_id);
create index if not exists idx_vaes_threads_user_id on public.vaes_threads(user_id);
create index if not exists idx_vaes_threads_updated_at on public.vaes_threads(updated_at desc);

create index if not exists idx_vaes_messages_thread_id on public.vaes_messages(thread_id);
create index if not exists idx_vaes_messages_created_at on public.vaes_messages(created_at);

create index if not exists idx_vaes_runs_thread_id on public.vaes_runs(thread_id);
create index if not exists idx_vaes_runs_project_id on public.vaes_runs(project_id);
create index if not exists idx_vaes_runs_status on public.vaes_runs(status);
create index if not exists idx_vaes_runs_created_at on public.vaes_runs(created_at desc);

create index if not exists idx_vaes_run_logs_run_id on public.vaes_run_logs(run_id);
create index if not exists idx_vaes_run_logs_created_at on public.vaes_run_logs(created_at);

-- ============================================================================
-- updated_at trigger for vaes_threads
-- ============================================================================
create or replace function public.handle_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

do $$
begin
  if not exists (
    select 1 from pg_trigger
    where tgname = 'trg_vaes_threads_updated_at'
      and tgrelid = 'public.vaes_threads'::regclass
  ) then
    create trigger trg_vaes_threads_updated_at
    before update on public.vaes_threads
    for each row
    execute function public.handle_updated_at();
  end if;
end
$$;

-- ============================================================================
-- Row Level Security
-- ============================================================================
alter table public.vaes_projects enable row level security;
alter table public.vaes_threads enable row level security;
alter table public.vaes_messages enable row level security;
alter table public.vaes_runs enable row level security;
alter table public.vaes_run_logs enable row level security;

-- Helper: drop a policy if it exists, so re-runs do not error on duplicates.
do $$
begin
  execute 'drop policy if exists "service_role full access on vaes_projects" on public.vaes_projects';
  execute 'drop policy if exists "authenticated read own projects via threads" on public.vaes_projects';
  execute 'drop policy if exists "service_role full access on vaes_threads" on public.vaes_threads';
  execute 'drop policy if exists "users manage own threads" on public.vaes_threads';
  execute 'drop policy if exists "service_role full access on vaes_messages" on public.vaes_messages';
  execute 'drop policy if exists "users manage own messages" on public.vaes_messages';
  execute 'drop policy if exists "service_role full access on vaes_runs" on public.vaes_runs';
  execute 'drop policy if exists "users manage own runs" on public.vaes_runs';
  execute 'drop policy if exists "service_role full access on vaes_run_logs" on public.vaes_run_logs';
  execute 'drop policy if exists "users read own run logs" on public.vaes_run_logs';
end
$$;

-- vaes_projects: service_role full access; authenticated users read own projects
create policy "service_role full access on vaes_projects"
  on public.vaes_projects
  for all
  to service_role
  using (true)
  with check (true);

create policy "authenticated read own projects via threads"
  on public.vaes_projects
  for select
  to authenticated
  using (
    exists (
      select 1 from public.vaes_threads t
      where t.project_id = public.vaes_projects.id
        and t.user_id = auth.uid()
    )
  );

-- vaes_threads: owner-only; service_role full access
create policy "service_role full access on vaes_threads"
  on public.vaes_threads
  for all
  to service_role
  using (true)
  with check (true);

create policy "users manage own threads"
  on public.vaes_threads
  for all
  to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

-- vaes_messages: owner-only (via thread); service_role full access
create policy "service_role full access on vaes_messages"
  on public.vaes_messages
  for all
  to service_role
  using (true)
  with check (true);

create policy "users manage own messages"
  on public.vaes_messages
  for all
  to authenticated
  using (
    exists (
      select 1 from public.vaes_threads t
      where t.id = public.vaes_messages.thread_id
        and t.user_id = auth.uid()
    )
  )
  with check (
    exists (
      select 1 from public.vaes_threads t
      where t.id = public.vaes_messages.thread_id
        and t.user_id = auth.uid()
    )
  );

-- vaes_runs: owner-only (via thread); service_role full access
create policy "service_role full access on vaes_runs"
  on public.vaes_runs
  for all
  to service_role
  using (true)
  with check (true);

create policy "users manage own runs"
  on public.vaes_runs
  for all
  to authenticated
  using (
    exists (
      select 1 from public.vaes_threads t
      where t.id = public.vaes_runs.thread_id
        and t.user_id = auth.uid()
    )
  )
  with check (
    exists (
      select 1 from public.vaes_threads t
      where t.id = public.vaes_runs.thread_id
        and t.user_id = auth.uid()
    )
  );

-- vaes_run_logs: owner-only (via run -> thread); service_role full access; inserts by service_role
create policy "service_role full access on vaes_run_logs"
  on public.vaes_run_logs
  for all
  to service_role
  using (true)
  with check (true);

create policy "users read own run logs"
  on public.vaes_run_logs
  for select
  to authenticated
  using (
    exists (
      select 1 from public.vaes_runs r
      join public.vaes_threads t on t.id = r.thread_id
      where r.id = public.vaes_run_logs.run_id
        and t.user_id = auth.uid()
    )
  );

-- ============================================================================
-- Realtime (optional; enable if Supabase Realtime is provisioned)
-- ============================================================================
do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime'
      and tablename = 'vaes_run_logs'
      and schemaname = 'public'
  ) then
    execute 'alter publication supabase_realtime add table public.vaes_run_logs';
  end if;
end
$$;

do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime'
      and tablename = 'vaes_runs'
      and schemaname = 'public'
  ) then
    execute 'alter publication supabase_realtime add table public.vaes_runs';
  end if;
end
$$;
