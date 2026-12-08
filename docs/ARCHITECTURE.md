# VAES Architecture — 3-Layer Oracle VPS + Supabase Realtime + PWA Chat App

## Overview

VAES (Vellu Autonomous Engineering System) is a standalone, headless engineering control plane. It runs as a Linux worker on an Oracle Cloud Ubuntu VPS and serves a mobile-friendly PWA chat control app at `vaes.velludigital.com`.

Any managed target repository (e.g. `vellu-ai-agency`, `biza-pro`) opts in by adding a `vaes.config.json` manifest at its repo root. The VAES runner clones the target repo, executes OpenCode headlessly, runs verification gates, self-heals failures, commits, pushes, and deploys — all while streaming live logs to the PWA via Supabase Realtime.

## Layer 1 — Oracle Cloud Ubuntu VPS (Headless Worker)

| Component | Purpose |
|-----------|---------|
| Compute | Oracle Cloud Free Tier Ubuntu 24.04 LTS VM (Ampere ARM shape recommended) |
| Container runtime | Docker + Docker Compose |
| Runner | Node 22 + TypeScript (`/runner/`) executing the autonomous job loop |
| CLI tooling | OpenCode CLI, Git, Wrangler (Cloudflare), Node/npm |
| Workspaces | `/opt/vaes/workspaces/<slug>` — persistent volume, one per managed target repo |
| Logs | Streamed to Supabase `vaes_run_logs` table in real time |

The runner polls (or subscribes via Supabase Realtime using the `service_role` key) for `vaes_runs` rows where `status = 'queued'`. For each queued run it:

1. Clones or pulls the target repo into `/opt/vaes/workspaces/<slug>`
2. Loads `vaes.config.json` from the target repo
3. Loads central `/standards/` rules into the OpenCode execution prompt
4. Runs OpenCode headlessly to implement the objective
5. Runs mandatory verification gates (`typecheckCommand`, `testCommand`, `buildCommand`)
6. On gate failure, feeds exact stderr back into OpenCode (up to 3 self-heal attempts), then marks the run `failed`
7. Commits and pushes to `defaultBranch` (or a feature branch), never touching `protectedPaths` (`wrangler.jsonc`, `.env*`)
8. Appends `--keep-vars` to Cloudflare Wrangler deploys
9. Runs `deployCommand`
10. Streams live log chunks to `vaes_run_logs` so the PWA updates in real time

### Safety guards enforced by the runner

- Never modifies `wrangler.jsonc` secrets or `.env*` files (`protectedPaths`)
- Always appends `--keep-vars` to Cloudflare Wrangler deploys (`keepVarsOnDeploy`)
- Commits and pushes to `main` (or `defaultBranch`)
- Runs `deployCommand` after successful gates
- Streams every log chunk to `vaes_run_logs`

## Layer 2 — Supabase (Control Plane Database + Realtime)

| Table | Purpose |
|-------|---------|
| `public.vaes_projects` | Managed target repos (slug, repo_url, framework, auto_deploy, ...) |
| `public.vaes_threads` | Chat threads (user-owned, chat or autonomous mode) |
| `public.vaes_messages` | Chat messages (user/assistant/system roles, run_id linkage) |
| `public.vaes_runs` | Autonomous runs (status lifecycle, commit_hash, deploy_url, error_summary) |
| `public.vaes_run_logs` | Live streamed log chunks (stdout/stderr/agent/gate) |

### RLS (Row Level Security)

All tables are locked to the authenticated owner:
- `auth.uid() = user_id` on `vaes_threads`, `vaes_messages`, `vaes_runs`, `vaes_run_logs`
- `service_role` (Oracle VPS runner) has full access for the headless worker

### Realtime

Supabase Realtime broadcasts `vaes_run_logs` inserts and `vaes_runs` status changes so the PWA chat app updates live without polling.

## Layer 3 — Mobile-First PWA Chat App (`apps/web/`)

| Feature | Description |
|---------|-------------|
| Stack | Next.js App Router + Tailwind CSS + Supabase Auth/Realtime |
| Manifest | `manifest.json` for PWA installability |
| Mobile viewport | `width=device-width, initial-scale=1` |
| Chat composer | Bottom-anchored input, mobile-optimised |
| Repo picker | Select a managed target repo (`vaes_projects`) |
| Mode switch | `Chat` vs `Autonomous Run` mode |
| Log drawer | Live streaming terminal/agent log drawer |
| Commit hash badge | Shows the latest commit hash per run |
| Deploy status indicator | Live deploy status (queued → deploying → completed/failed) |
| Deployment target | Cloudflare Pages/Workers at `vaes.velludigital.com` |

### Data flow (chat → run → deploy)

1. User opens the PWA, authenticates via Supabase Auth, picks a repo and mode.
2. In `Chat` mode: user sends a message → stored in `vaes_messages` → response streamed back.
3. In `Autonomous Run` mode: user submits a prompt → a `vaes_runs` row is created with `status = 'queued'` → the VPS runner picks it up → logs stream to `vaes_run_logs` → run completes with `commit_hash` and `deploy_url` → PWA shows the badge and status indicator.

## Security

- Supabase service-role key is server-side only (VPS runner env), never exposed to the browser.
- RLS enforces user-level isolation: a user can never access another user's threads, messages, runs, or logs.
- No secrets committed to the repository; `.env.example` documents required variables only.
- `protectedPaths` (`wrangler.jsonc`, `.env*`) are never modified by the runner.

## Environment variables (Oracle VPS `.env`)

| Variable | Purpose | Example |
|----------|---------|---------|
| `SUPABASE_URL` | Supabase project URL | `https://<project-ref>.supabase.co` |
| `SUPABASE_SERVICE_ROLE_KEY` | Service-role key (runner full access, server-side only) | `eyJ...` |
| `OPENAI_API_KEY` | OpenCode LLM provider key | `sk-...` |
| `ANTHROPIC_API_KEY` | Anthropic LLM provider key (optional) | `sk-ant-...` |
| `GITHUB_TOKEN` | GitHub PAT for cloning/pushing target repos | `ghp_...` |
| `WRANGLER_API_TOKEN` | Cloudflare API token for Wrangler deploys | `...` |
| `VAES_WORKSPACE_ROOT` | Working directory for cloned repos | `/opt/vaes/workspaces` |
| `VAES_PUBLIC_URL` | Public URL of the PWA | `https://vaes.velludigital.com` |
| `NEXT_PUBLIC_SUPABASE_URL` | PWA Supabase URL (browser-safe) | `https://<project-ref>.supabase.co` |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | PWA Supabase anon key (browser-safe) | `eyJ...` |

## Repository layout

```
vaes/
  standards/rules/        — Migrated VAES rules, prompts, checklists, playbooks
  standards/skills/       — Reusable VAES/engineering skills (referenced, not copied)
  schemas/vaes-config.schema.json — vaes.config.json JSON Schema
  docs/ARCHITECTURE.md    — This document
  supabase/migrations/001_vaes_control_plane.sql — Control plane schema + RLS
  runner/                 — Headless VPS worker (TypeScript + Node 22)
  docker/                 — Dockerfile + docker-compose for Oracle VPS
  apps/web/               — Mobile-first PWA chat & run monitor (Next.js)
```
