# VAES — AI Coding Agent Governance (Standalone Repo)

This document establishes rules for AI coding agents working on the standalone VAES repository (`bdllifydigital-crypto/vaes`).

## 1. Purpose

VAES is a headless engineering control plane. It is a development tool, not a runtime product application. Reuse existing components, services, utilities, types, and database structures whenever appropriate.

## 2. Protected structure

Do not remove or alter:
- `standards/rules/` — centralized VAES rules, prompts, checklists, playbooks
- `standards/skills/` — reusable VAES/engineering skills (referenced, not copied)
- `schemas/vaes-config.schema.json` — `vaes.config.json` manifest schema
- `supabase/migrations/001_vaes_control_plane.sql` — control plane schema + RLS
- `runner/` — headless VPS worker scaffold
- `docker/` — Docker setup for Oracle Cloud VPS
- `apps/web/` — mobile-first PWA chat & run monitor

## 3. Security

- Never commit secrets, API keys, service-role keys, or `.env*` real values.
- `.env.example` files document required variables only (placeholder values).
- RLS and tenant isolation are security boundaries.

## 4. Verification

Before marking work complete:
- `npm run typecheck` (or `npx tsc --noEmit`) in `/runner` → 0 errors
- `npm run typecheck` (or `npx tsc --noEmit`) in `/apps/web` → 0 errors
- SQL migration reviewed for RLS correctness
