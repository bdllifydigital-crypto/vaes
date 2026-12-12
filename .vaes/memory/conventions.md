# VAES Engineering Memory — Conventions

## Code Conventions

### TypeScript
- Strict mode enabled (`tsconfig.json`)
- ESLint with `eslint-config-next`
- No `any` without `eslint-disable` comment

### API Routes / Server Functions
- All route handlers under `src/app/api/**/route.ts`
- `organization_id` / `user_id` comes from session context, never from request body
- `getAuthenticatedSupabaseClient()` resolves user + active organization
- `getSupabaseAdminClient()` uses service-role key (bypasses RLS — server-side only)

### Database
- Migration-based schema changes in `supabase/migrations/`
- Numbered sequentially (001, 002, ...)
- RLS enabled on all tenant tables
- `user_id` on every user-scoped table
- `updated_at` triggers via `handle_updated_at()` function

### Frontend
- Next.js App Router with React Server Components
- Tailwind CSS
- Mobile-first responsive design
- Server Actions for form mutations (`'use server'`)
- No external state management (no Zustand, Redux, React Query)

### Testing
- `npm run typecheck` → `tsc --noEmit`
- `npm run lint` → ESLint
- Test commands defined per target repo in `vaes.config.json`

## AGENTS.md Governance Rules (adapted for standalone VAES)

1. One unified control plane application
2. Never create separate frontend for an individual capability
3. Never duplicate authentication
4. Never duplicate database infrastructure when an existing service can support the requirement
5. Never duplicate API layers without a documented architectural reason
6. Reuse existing components, services, utilities, types, and database structures whenever appropriate
7. Strict tenant isolation — a user must never access another user's threads, messages, runs, or logs
8. No secrets in browser
9. Validate external inputs
10. Database changes must be migration-based and reversible where practical

## Pre-Installed Compute Dependency Policy
- **Mandatory Reuse:** All agents MUST use the pre-installed compute dependencies (
ext, eact, eact-dom, inext, ite, @supabase/supabase-js, @supabase/ssr, 	ailwindcss, @tailwindcss/postcss, postcss, 	ypescript, lucide-react, and native etch) rather than adding new third-party npm packages.
- **No Unapproved Downloads:** The runner enforces 
pm install --offline against /opt/vaes-template-cache. Do NOT introduce new dependencies in package.json unless strictly unavoidable and explicitly flagged to the Owner.
