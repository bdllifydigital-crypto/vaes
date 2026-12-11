# VAES — How to Invoke

## Overview

VAES (Vellu Autonomous Engineering System) is an engineering orchestration system that runs **inside OpenCode**. It uses OpenCode's native subagent mechanism to delegate work to specialist agents, coordinate dependencies, track progress, and produce evidence-backed completion reports.

VAES is **not** a separate application, separate frontend, or separate infrastructure. It is a coordination layer built on OpenCode's existing subagent capability.

## Invocation

To invoke VAES, use OpenCode's native subagent mechanism to call the **VAES Chief of Staff**:

```
agent: vaes-chief-of-staff
```

Pass your engineering objective as the `prompt` parameter. The Chief of Staff will:

1. Receive and clarify the objective
2. Inspect relevant project context
3. Decompose the objective into tasks
4. Delegate tasks to appropriate specialist subagents
5. Coordinate dependencies and execution order
6. Collect specialist findings and implementation results
7. Coordinate QA testing and Independent Reviewer review
8. Produce a consolidated completion report

## Available Specialist Agents

| Specialist | Responsibility | Mode |
|------------|---------------|------|
| `technology-architect` | Architecture, system design, technical standards, risk identification | Read-only subagent |
| `frontend-engineer` | React/Next.js UI, components, pages, accessibility | Read/write subagent |
| `backend-engineer` | Server-side logic, APIs, integrations, business rules, validation | Read/write subagent |
| `database-engineer` | Schemas, relationships, queries, indexes, RLS policies, migrations | Read/write subagent (no production execution) |
| `security-engineer` | Auth, authorisation, RLS, tenant isolation, secrets, API security | Read-only subagent |
| `qa-engineer` | Tests, integration tests, regression testing | Read/write subagent (test files only) |
| `independent-reviewer` | Independent read-only review of implementation | Read-only subagent |
| `devops-engineer` | GitHub workflows, Cloudflare config, deployment config | Read-only subagent |
| `ai-engineer` | AI integrations, model routing, prompts, tool use | Read/write subagent |
| `research-specialist` | Official docs, package behaviour, technical alternatives | Read-only subagent |

## Task Lifecycle

VAES follows this lifecycle for every engineering objective:

```
1. Objective received
   ↓
2. Scope and risks established (Chief of Staff inspects context)
   ↓
3. Tasks decomposed (Chief of Staff breaks into units)
   ↓
4. Specialists assigned (based on role and boundaries)
   ↓
5. Implementation performed (specialists execute via subagent)
6. Tests executed (QA Engineer runs relevant tests)
7. Independent review completed (Independent Reviewer evaluates)
8. Findings corrected (Specialists fix review findings)
9. Final verification performed (QA + Reviewer confirm)
10. Results reported (Chief of Staff consolidates)
```

Tasks must not be marked complete merely because an agent says they finished. Completion must be supported by:
- Files changed (with paths)
- Tests executed and their results
- Typecheck/lint results where applicable
- Security findings
- Independent Reviewer findings
- Outstanding limitations

## VAES Directory Structure

```
.vaes/
  tasks/          — Task state files (task-<NNN>.json)
  memory/         — Engineering context (architecture, conventions, decisions, issues)
  VAES-USAGE.md   — This file
```

## Safety Boundaries

- VAES **never** modifies production database objects
- VAES **never** executes production Supabase migrations
- VAES **never** changes production secrets or environment variables
- VAES **never** deploys to production
- VAES **never** pushes directly to `main` or merges pull requests
- VAES **never** exposes production credentials
- VAES **never** modifies the six protected product AI agents unless explicitly instructed
- Independent Reviewer is strictly read-only — never modifies code
- No privileged connection strings or credentials may be logged, reported, or committed

## Example Invocation

```
[Invoke subagent: vaes-chief-of-staff]
prompt: "Investigate and resolve the duplicate requireFeatureAccess implementations in src/lib/database/feature-access.ts and src/lib/organization/access.ts. Consolidate to a single authoritative implementation, add tests, and get Independent Reviewer sign-off."
```

The Chief of Staff will delegate to the appropriate specialists (Backend Engineer for implementation, Security Engineer for authorization review, QA Engineer for testing, Independent Reviewer for independent verification), coordinate dependencies, and produce a consolidated completion report.
