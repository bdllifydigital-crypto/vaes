# VAES — Vellu Autonomous Engineering System (Standalone)

VAES is a headless engineering control plane that runs as a Linux worker on an Oracle Cloud Ubuntu VPS and serves a mobile-friendly PWA chat control app at `vaes.velludigital.com`.

Managed target repositories (e.g. `vellu-ai-agency`, `biza-pro`) opt in by adding a `vaes.config.json` manifest at their repo root. The VAES VPS runner clones the target repo, executes OpenCode headlessly, runs verification gates, self-heals failures, commits, pushes, and deploys — streaming live logs to the PWA via Supabase Realtime.

## Repository layout

```
vaes/
  standards/rules/        — Migrated VAES rules, prompts, checklists, playbooks
  standards/skills/       — Reusable VAES/engineering skills (referenced, not copied)
  schemas/vaes-config.schema.json — vaes.config.json JSON Schema
  docs/ARCHITECTURE.md    — 3-layer Oracle VPS + Supabase + PWA architecture
  supabase/migrations/001_vaes_control_plane.sql — Control plane schema + RLS
  runner/                 — Headless VPS worker (TypeScript + Node 22)
  docker/                 — Dockerfile + docker-compose for Oracle VPS
  apps/web/               — Mobile-first PWA chat & run monitor (Next.js)
```

## Environment variables (Oracle VPS `.env`)

See `docs/ARCHITECTURE.md` for the full list. Copy `runner/.env.example` to `runner/.env` and fill in real values. Never commit `.env`.

## Quick start

```bash
# Clone
git clone https://github.com/bdllifydigital-crypto/vaes.git
cd vaes

# Runner
cd runner
cp .env.example .env   # fill in SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, GITHUB_TOKEN, etc.
npm install
npm run typecheck      # 0 errors expected

# Web PWA
cd ../apps/web
npm install
npm run typecheck      # 0 errors expected

# Docker (Oracle VPS)
docker compose -f docker/docker-compose.yml up -d
```

## Security

- No tenant secrets, API keys, or credentials are committed to this repository.
- Supabase service-role key is server-side only (Oracle VPS runner).
- RLS locks `vaes_threads`, `vaes_messages`, `vaes_runs`, `vaes_run_logs` to the authenticated owner.
- The runner never modifies `wrangler.jsonc` secrets or `.env*` files and always appends `--keep-vars` to Wrangler deploys.
