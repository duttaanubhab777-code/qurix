# Phase 6 Migration Notes — PWA, Notifications, Observability & Polish

- **New MongoDB Collection**: `notifications` (`Notification` model with `{ userId: 1, readAt: 1, createdAt: -1 }` and 90-day TTL index on `createdAt`).
  - Run `pnpm --filter server run sync:indexes` once after deploying to sync the new `Notification` indexes (also included in `server/scripts/sync-indexes.js`).
- **Schema Extension**: `Question.revisions` optional array added (default `[]`, backwards-compatible with all existing question documents).
- **Optional Environment Variable**:
  - `ERROR_WEBHOOK_URL` (optional, default `""`): if set in production, unhandled 5xx errors post a JSON alert payload (non-blocking, 3s timeout).
- **Dependencies**: Zero new npm/pnpm packages added (`pnpm install` not required).
- **PWA & Capacitor Compatibility**:
  - `client/public/sw.js` and `client/public/offline.html` added; SW registration automatically skips Capacitor native runtime and DEV mode, and strictly excludes `/api/*` from caching.
  - `server/src/app.js` serves `/sw.js` and `/manifest.webmanifest` with `Cache-Control: no-cache, no-store, must-revalidate`.
