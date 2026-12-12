# VAES — Agent Workforce Architecture

## 1. Organisational Hierarchy
Owner / Engineering Director: Bradley
└── Primary Orchestrator: vaes-chief-of-staff (mode: primary)
├── technology-architect   (mode: subagent | read-only)
├── frontend-engineer      (mode: subagent | scoped write)
├── backend-engineer       (mode: subagent | scoped write)
├── database-engineer      (mode: subagent | migration files only, no prod exec)
├── ai-engineer            (mode: subagent | scoped write)
├── qa-engineer            (mode: subagent | test files + approved test runs)
├── security-engineer      (mode: subagent | read-only)
├── devops-engineer        (mode: subagent | read-only)
├── research-specialist    (mode: subagent | read-only)
└── independent-reviewer   (mode: subagent | strictly read-only, no task delegation)


## 2. Permission Matrix

| Agent ID | Mode | Read/Search | Edit/Write | Bash | Task Delegation |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `vaes-chief-of-staff` | `primary` | Allow | `write: allow` (reports/tasks/memory), `edit: deny` | `deny` | Allow (10 specialists) |
| `technology-architect` | `subagent` | Allow | `deny` | `deny` | `deny` |
| `frontend-engineer` | `subagent` | Allow | `ask` (frontend scope) | `deny` | `deny` |
| `backend-engineer` | `subagent` | Allow | `ask` (backend scope) | `deny` | `deny` |
| `database-engineer` | `subagent` | Allow | `ask` (migrations only) | `deny` | `deny` |
| `ai-engineer` | `subagent` | Allow | `ask` (AI/agent scope) | `deny` | `deny` |
| `qa-engineer` | `subagent` | Allow | `edit: deny`, `write: ask` (tests only) | `ask` (approved tests) | `deny` |
| `security-engineer` | `subagent` | Allow | `deny` | `deny` | `deny` |
| `devops-engineer` | `subagent` | Allow | `deny` | `deny` | `deny` |
| `research-specialist` | `subagent` | Allow | `deny` | `deny` | `deny` |
| `independent-reviewer` | `subagent` | Allow | `deny` | `deny` | `deny` |

## 3. Quality & Review Gates

1. **Gate 1 — Requirements**: Objective, scope, and acceptance criteria recorded in `.vaes/tasks/task-<NNN>.json`.
2. **Gate 2 — Architecture**: `technology-architect` reviews structural or cross-system changes.
3. **Gate 3 — Implementation**: Assigned write-capable specialist(s) implement scoped changes.
4. **Gate 4 — QA**: `qa-engineer` executes typecheck, lint, and tests; reports actual command output.
5. **Gate 5 — Security**: `security-engineer` audits RLS, auth boundaries, input validation, and secrets hygiene.
6. **Gate 6 — Independent Review**: `independent-reviewer` performs read-only verification and issues PASS/FAIL findings.
7. **Gate 7 — Chief of Staff Consolidation**: `vaes-chief-of-staff` updates `.vaes/memory/` and writes the final report.
8. **Gate 8 — Owner Approval**: Bradley approves any merge to `main`, production migration, or production deployment.

## Pre-Installed Compute Dependency Policy
- **Mandatory Reuse:** All agents MUST use the pre-installed compute dependencies (
ext, eact, eact-dom, inext, ite, @supabase/supabase-js, @supabase/ssr, 	ailwindcss, @tailwindcss/postcss, postcss, 	ypescript, lucide-react, and native etch) rather than adding new third-party npm packages.
- **No Unapproved Downloads:** The runner enforces 
pm install --offline against /opt/vaes-template-cache. Do NOT introduce new dependencies in package.json unless strictly unavoidable and explicitly flagged to the Owner.
