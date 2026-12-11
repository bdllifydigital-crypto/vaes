create table if not exists public.vaes_project_requests (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null,
  name text not null,
  slug text not null,
  framework text check (framework in ('vinext', 'opennext', 'nextjs', 'node')) default 'nextjs' not null,
  auto_deploy boolean default true not null,
  status text check (status in ('queued', 'creating', 'completed', 'failed')) default 'queued' not null,
  project_id uuid references public.vaes_projects(id) on delete set null,
  error_summary text,
  created_at timestamptz default now() not null
);

alter table public.vaes_project_requests enable row level security;

drop policy if exists "service_role full access on vaes_project_requests" on public.vaes_project_requests;
drop policy if exists "users manage own project requests" on public.vaes_project_requests;

create policy "service_role full access on vaes_project_requests"
  on public.vaes_project_requests
  for all
  to service_role
  using (true)
  with check (true);

create policy "users manage own project requests"
  on public.vaes_project_requests
  for all
  to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

grant select, insert on table public.vaes_project_requests to authenticated;
grant select on table public.vaes_projects to authenticated;

drop policy if exists "authenticated_read_projects" on public.vaes_projects;
create policy "authenticated_read_projects"
  on public.vaes_projects
  for select
  to authenticated
  using (true);

do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime'
      and tablename = 'vaes_project_requests'
      and schemaname = 'public'
  ) then
    execute 'alter publication supabase_realtime add table public.vaes_project_requests';
  end if;
end
$$;
