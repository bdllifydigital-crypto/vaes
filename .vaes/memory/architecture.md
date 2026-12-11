# VAES Engineering Memory — Architecture

## Repository

- **Repository**: `bdllifydigital-crypto/vaes` (standalone VAES control plane)
- **Branch**: `main`
- **Remote**: `https://github.com/bdllifydigital-crypto/vaes.git`

## Core Stack

- **Control Plane**: Supabase (PostgreSQL + Auth + Realtime)
- **VPS Worker**: Ubuntu 24.04 LTS + Node 22 + Docker (Oracle Cloud Free Tier)
- **Runner Language**: TypeScript + Node 22 (headless OpenCode execution)
- **Target Repos**: Next.js (vinext / opennext / nextjs) and Node projects deployed to Cloudflare Pages/Workers via Wrangler
- **Chat UI**: Next.js App Router + Tailwind + Supabase Auth/Realtime PWA
- **Language**: TypeScript, strict mode
- **Testing**: Jest + vitest (per target repo manifest)
- **Styling**: Tailwind CSS

## Deployment Configuration

- `wrangler.jsonc` — Cloudflare Workers config (production target)
- `--keep-vars` appended to all Wrangler deploys (preserves existing secrets/env vars)
- `vaes.config.json` — per-target-repo manifest consumed by the VPS runner

## Multi-Tenancy Model

- Strict tenant isolation enforced at the Supabase RLS layer
- `auth.uid()` used as the ownership boundary on `vaes_threads`, `vaes_messages`, `vaes_runs`, `vaes_run_logs`
- Service-role key (server-side only, Oracle VPS runner) has full access for the headless worker

## RLS & Security

- Supabase service-role key is server-side only (never exposed to browser)
- RLS enforces tenant isolation at database level
- No secrets committed to the repository

## Migration Chain

- `supabase/migrations/001_vaes_control_plane.sql` — initial VAES control plane schema

## Neon Isolated Testing Environment (reference)

VAES uses a dedicated Neon testing branch for PostgreSQL migration validation, isolated from production and all live Supabase projects. Specific project/branch IDs are not hardcoded here; they are supplied at runtime via environment variables.
