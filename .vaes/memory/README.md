# VAES Engineering Memory

This directory contains persistent engineering context for the Vellu Autonomous Engineering System (VAES).

## Files

| File | Purpose |
|------|---------|
| `architecture.md` | Current platform architecture summary |
| `conventions.md` | Engineering conventions and patterns |
| `decisions.md` | Architecture and implementation decisions |
| `VAES-USAGE.md` | How to invoke VAES and the specialist agent inventory |
| `task-tracking.md` | VAES task state file format and lifecycle |

## Purpose

This memory system allows VAES to retain context across task executions without repeatedly rediscovering repository structure, conventions, and prior decisions. It is maintained by the Chief of Staff and updated after each completed task.

## Usage

- Before starting a new objective, the Chief of Staff reads relevant memory files to understand context.
- After completing a task, the Chief of Staff updates relevant memory files with new decisions, findings, and test results.
- The Independent Reviewer may also update memory files with review findings.

## Security

- No tenant secrets, API keys, service-role keys, or repo-specific credentials are stored in this directory.
- Reference secrets by name only (e.g., `SUPABASE_SERVICE_ROLE_KEY`), never by value.
