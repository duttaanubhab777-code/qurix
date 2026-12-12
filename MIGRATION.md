# Final Migration Guide (Phases 0–7)

## 1. Environment Variables (`server/.env` & Render Environment)
Review `server/.env.example` for the complete list. Key updates from the original baseline:
- **Recommended**: Set `SUPER_ADMIN_EMAILS=your-email@gmail.com` (`ADMIN_EMAILS` still works as a deprecated alias).
- **Defaults built in** (override only if needed):
  - `JWT_ACCESS_EXPIRES_IN=15m`
  - `JWT_REFRESH_EXPIRES_IN=30d`
  - `MAX_SESSIONS_PER_USER=10`
  - `ENABLE_CAPACITOR_ORIGINS=false`
  - `OCR_CONCURRENCY=1`
  - `ERROR_WEBHOOK_URL=` (optional 5xx alert webhook)

## 2. MongoDB Index Sync
Run once against your target MongoDB database (syncs all 18 Mongoose models including `Notification`, `AuditLog`, `AppSetting`, `TestAttempt`, `Question`):
```bash
pnpm --filter server run sync:indexes
```

## 3. Initial Super Admin Bootstrap (if starting from an empty DB)
```bash
pnpm --filter server run seed:admin
```

## 4. Zero Breaking Changes
- Existing API response envelope `{ success, message, data, meta }` and all existing URLs remain preserved.
- Existing `REVIEWER` role records are normalized cleanly to `TEACHER`.
- No new npm packages were added in Phases 5–7 (`pnpm install` is not required if Phase 4 dependencies are already installed).
