# VAES Engineering Memory — Current Project State

- **Last Updated**: 2026-12-11
- **Active Branch**: `feat/vaes-11-agent-workforce`
- **Production Baseline (`main`)**: `c5b8e86`
- **Control Plane UI**: Deployed to Cloudflare Pages (`https://vaes.velludigital.com`), auth-gated via Supabase Auth, Realtime-enabled on `vaes_runs`, `vaes_run_logs`, `vaes_messages`, and `vaes_project_requests`.
- **VPS Runner**: Running in Docker (`vaes-runner`) on Oracle Cloud VPS (`/opt/vaes`), polling runs, project bootstrap requests, and chat messages.
- **Workforce Status**: All 11 OpenCode agents installed in `.opencode/agents/` with `vaes-chief-of-staff` configured as primary orchestrator.
