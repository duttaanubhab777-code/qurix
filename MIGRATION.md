# Phase 5 Migration Notes — Admin & Teacher Console (§5, §4.5)

- **Database Migrations**: None. No Mongoose schemas or indexes were changed in Phase 5.
- **Environment Variables**: None added or changed.
- **Dependencies**: Zero new npm/pnpm packages added (`pnpm install` not required if Phase 4 dependencies are already installed).
- **Routing & Backwards Compatibility**:
  - `/admin` now mounts the modular `AdminConsoleLayout` shell with nested routes:
    - `/admin/overview` (Admin / Super Admin KPIs, 14-day SVG sparklines, Needs Attention queue)
    - `/admin/studio` (Question Studio — existing full functionality preserved)
    - `/admin/question-bank` (Question Bank inside console, while `/question-bank` remains active)
    - `/admin/passages` (Comprehension Passages CRUD with `MathText` preview)
    - `/admin/exams` (Exams, Blueprints & Tests management)
    - `/admin/review` (Review Queue)
    - `/admin/users` (User management, bulk actions, Role Change sheet, Force Logout)
    - `/admin/audit` (Audit log viewer, JSON diff, Super Admin CSV export)
    - `/admin/settings` (Super Admin platform toggles & Danger Zone syllabus seed)
  - Existing bookmarks/links to `/admin?edit=<questionId>` automatically redirect to `/admin/studio?edit=<questionId>`.
  - `/admin/code-upload-docs` remains preserved as a direct route.
- **Deploy Steps**:
  1. Extract `qurix-phase5-changed-files.zip` into repo root.
  2. Run `pnpm --filter client test && pnpm build`.
  3. Commit and push to GitHub (Render auto-deploys from `main`).
