# VAES Engineering Memory — Known Issues

## Active / Tracked Issues

1. **KI-001 — Headless Runner Default Agent Flag**
   - **Area**: `runner/src/index.ts`
   - **Description**: `runOpenCodeHeadless` previously invoked `opencode run` without `--agent vaes-chief-of-staff`, bypassing the Chief of Staff orchestrator during VPS autonomous runs.
   - **Status**: Resolved on branch `feat/vaes-11-agent-workforce`.

2. **KI-002 — Oracle Cloud VPS Host Node Runtime**
   - **Area**: Oracle Cloud VPS (`vaes-runner-vnic`)
   - **Description**: Node 22 runs inside the `vaes-runner` Docker container (`docker/Dockerfile.runner`), not directly on the Oracle Linux host OS. Host maintenance commands must use `python3`, `sed`, or `docker exec vaes-runner`.
   - **Status**: Documented operational constraint.

3. **KI-003 — GitHub PAT Repository Creation Scope**
   - **Area**: `runner/src/bootstrap.ts`
   - **Description**: Creating new private repositories via `POST /user/repos` requires a GitHub Classic PAT with `repo` scope or a Fine-Grained PAT with `Administration: Read and write` across All repositories.
   - **Status**: Resolved on VPS; documented for future token rotations.
