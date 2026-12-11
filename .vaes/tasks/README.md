# VAES Task Tracking

This directory contains task state files for the Vellu Autonomous Engineering System (VAES).

## Task File Format

Each task is stored as `task-<NNN>.json` with the following schema:

```json
{
  "taskId": "task-001",
  "objective": "Human-readable objective description",
  "status": "pending|in_progress|completed|blocked|failed",
  "priority": "critical|high|medium|low",
  "createdAt": "ISO timestamp",
  "updatedAt": "ISO timestamp",
  "createdBy": "vaes-chief-of-staff",
  "specialist": "technology-architect|frontend-engineer|backend-engineer|database-engineer|security-engineer|qa-engineer|independent-reviewer|devops-engineer|ai-engineer|research-specialist",
  "dependencies": ["task-000"],
  "deliverables": [],
  "findings": [],
  "filesChanged": [],
  "testsRun": [],
  "reviewStatus": "pending|passed|failed|not_required",
  "reviewerFindings": [],
  "blocker": null,
  "regressionRisks": [],
  "nextAction": null
}
```

## Task States

- `pending` — Task created, not yet started
- `in_progress` — Specialist is actively working
- `completed` — Task completed, tests pass, review passed
- `blocked` — Task cannot proceed due to external dependency
- `failed` — Task failed; cannot proceed without intervention

## Naming Convention

Files are named `task-<sequence>.json` where `<sequence>` is a zero-padded integer starting at `001`.

## Creation

Tasks are created by the VAES Chief of Staff when decomposing an engineering objective. Specialists update task files as they work.
