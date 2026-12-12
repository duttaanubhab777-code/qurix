# Qurix Phase 1 — Migration & Deployment Notes

## 1. New / Updated Environment Variables (`server/.env` & Render Dashboard)
All new variables have safe defaults so existing deployments will not crash on boot, but setting `SUPER_ADMIN_EMAILS` is recommended:

| Variable | Default | Purpose |
| --- | --- | --- |
| `SUPER_ADMIN_EMAILS` | Falls back to `ADMIN_EMAILS` | Comma-separated emails eligible for verified `SUPER_ADMIN` bootstrap (replaces `ADMIN_EMAILS`, which still works as a deprecated alias). |
| `MAX_SESSIONS_PER_USER` | `5` | Maximum concurrent active refresh sessions per user (oldest sessions are revoked when exceeded). |
| `ENABLE_CAPACITOR_ORIGINS` | `false` | Set to `true` only if serving an Android/iOS Capacitor shell (`capacitor://localhost`, `http://localhost`). |
| `OCR_CONCURRENCY` | `2` | Reserved concurrency limit for OCR processing on Render free tier (512 MB RAM). |

## 2. One-Time Database Migration (Legacy `REVIEWER` → `TEACHER`)
Phase 1 promotes `REVIEWER` to the canonical `TEACHER` role (while keeping runtime normalization for safety). After deploying Phase 1, run the idempotent migration script once against your MongoDB database:

```bash
node server/scripts/migrate-reviewer-to-teacher.js
```

## 3. Bootstrapping / Seeding a Super Admin
- **Automatic on boot**: On server startup, any existing verified user whose email is listed in `SUPER_ADMIN_EMAILS` (or `ADMIN_EMAILS`) is automatically promoted to `SUPER_ADMIN`.
- **Manual CLI seed** (optional, e.g., fresh database):
  ```bash
  node server/src/database/seeds/admin.seed.js --email owner@example.com --password "StrongPassword123!"
  ```

## 4. Breaking / Behavioral Changes to Note
- `POST /api/v1/auth/register` has been removed (`404`). All new accounts must register via Zero-Proxy Hosted OTP (`POST /api/v1/auth/otp/register/start`).
- Changing a user's role/status or password now bumps `tokenVersion` and immediately revokes all active sessions for that user.
- `AppSetting` singleton collection (`appsettings`) is auto-created on first admin settings update; defaults are `registrationOpen: true`, `maintenanceMode: false`, `requireReviewForTeachers: true`, `allowSelfApprove: false`, `hideLeaderboardNames: false`.
