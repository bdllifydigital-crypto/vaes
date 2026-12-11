# VAES Engineering Memory — Decisions

## Decision: Standalone VAES Control Plane Repository

### Decision ID
DEC-001

### Decision
Extract the VAES system out of `vellu-ai-agency` (and `biza-pro`) into its own standalone repository at `bdllifydigital-crypto/vaes`, designed to run as a headless Linux worker on an Oracle Cloud Ubuntu VPS and serve a mobile-friendly PWA chat control app.

### Rationale
- VAES is a cross-repo engineering orchestration system, not a feature of a single application
- A standalone repo lets any managed target repository (`vellu-ai-agency`, `biza-pro`, future repos) opt in via a `vaes.config.json` manifest
- Separation of control plane (VAES) from product applications keeps the six protected product AI agents untouched

### Configuration
- Standalone repo: `bdllifydigital-crypto/vaes`
- Target repos carry `vaes.config.json` at repo root
- Control plane database: Supabase (`public.vaes_projects`, `vaes_threads`, `vaes_messages`, `vaes_runs`, `vaes_run_logs`)
- Runner: headless Node 22 TypeScript worker on Oracle Cloud Ubuntu VPS
- Chat UI: mobile-first Next.js PWA at `vaes.velludigital.com`

### Outstanding Risks
- Oracle Cloud Free Tier compute limits (ARM/Ampere shape, memory constraints)
- Free tier branch/instance auto-suspends; worker must handle reconnection
- OpenCode headless mode availability and authentication must be configured on the VPS
