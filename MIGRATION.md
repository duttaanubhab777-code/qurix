# Phase 4 Migration Notes — Student Experience

## Database, Environment & Dependencies
- **No database migrations required.**
- **No new environment variables required.**
- **No new npm/pnpm dependencies added** (no `pnpm install` needed).

## API Endpoints Used (Already Implemented in Phase 1–2)
- `GET /api/v1/auth/sessions` and `POST /api/v1/auth/logout-all` are now wired in `client/src/services/auth.api.js` and `ProfilePage.jsx`.
- `PATCH /api/v1/users/profile` now persists `preferences.theme`, `preferences.motion`, `preferences.language`, `classLevels`, `targetExamIds`, and `leaderboardOptOut`.
- `GET /api/v1/attempts/active` powers the Dashboard Resume Test card (C1).
