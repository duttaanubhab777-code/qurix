# Qurix

<p align="center"><strong>A structured question bank, mock-test engine, and assessment platform for senior-secondary and competitive-exam learners (JEE, NEET, WBJEE &amp; Boards).</strong></p>
<p align="center"><img src="./docs/diagrams/qurix-system-architecture.svg" alt="Qurix system architecture" width="100%"></p>
<p align="center">
  <img alt="React 19" src="https://img.shields.io/badge/React-19-61DAFB?logo=react&logoColor=20232A">
  <img alt="Vite 8" src="https://img.shields.io/badge/Vite-8-646CFF?logo=vite&logoColor=white">
  <img alt="Tailwind CSS 4" src="https://img.shields.io/badge/Tailwind_CSS-4-06B6D4?logo=tailwindcss&logoColor=white">
  <img alt="Express 5" src="https://img.shields.io/badge/Express-5-000000?logo=express&logoColor=white">
  <img alt="Mongoose 9" src="https://img.shields.io/badge/Mongoose-9-880000">
  <img alt="Vitest 5" src="https://img.shields.io/badge/Vitest-5-6E9F18?logo=vitest&logoColor=white">
</p>

## Implementation Status

| Module | Status | Key Capabilities |
| --- | --- | --- |
| **Auth & Security** | Production-ready | Zero-Proxy OTP registration/reset, HttpOnly JWT access + rotating refresh tokens with grace window, `tokenVersion` revocation, CORS/CSRF Origin guard, Helmet, global & route-specific rate limiters |
| **RBAC & Governance** | Production-ready | 4-tier hierarchy (`STUDENT` < `TEACHER` < `ADMIN` < `SUPER_ADMIN`), permission matrix enforced server & client, last-`SUPER_ADMIN` guard, self-modification block, `seed:admin` CLI |
| **Question Bank & Studio** | Production-ready | Single/Multiple/Numerical/Integer/True-False/Subjective types, KaTeX math, Cloudinary ref-counted image assets, OCR & bulk import, review workflow, 15-snapshot revision history, EN/BN `translationGroupId` pairing |
| **Test Engine & Attempts** | Production-ready | Blueprint & custom practice generation, active attempt recovery (`GET /attempts/:id`), atomic parallel autosave (`PUT /responses`, `/bulk`), idempotent submit, offline queue & reconnect sync |
| **Gamification & Analytics** | Production-ready | Atomic point awards (`+2` correct, `+1` partial), IST lazy weekly leaderboard rollover, staff exclusion & privacy toggle, student overview, per-test teacher analytics |
| **Admin & Teacher Console** | Production-ready | Role-aware `/admin/*` console (Overview with 14-day inline SVG sparklines, Question Studio, Question Bank, Passages, Exams & Blueprints, Review Queue, Users, Audit Log, Platform Settings) |
| **PWA & Notifications** | Production-ready | Static-only Service Worker (`sw.js`, never caches `/api/*`), branded `offline.html`, install prompt hook, in-app `Notification` model (90-day TTL) + header `NotificationBell` |
| **Observability & Exports** | Production-ready | `/api/v1/health` with live DB ping/latency/version/memory, `requestId` on every response/error, optional `ERROR_WEBHOOK_URL`, formula-sanitized CSV exports (Audit, Users, Results) |
| **Theming & Accessibility** | Production-ready | Zero-flash Light / Dark / System themes (`>= 4.5:1` WCAG 2.1 AA verified by automated test), 60fps `full`/`lite`/`off` motion modes, skip-to-content landmark, mobile 360px touch layout |

---

## Architecture

Qurix is a **modular monolith** built with pnpm workspaces (`client/` + `server/`) designed to run cleanly on Render's free tier (512 MB RAM, zero background cron required).

<img src="./docs/diagrams/qurix-request-lifecycle.svg" alt="Request lifecycle through middleware, controller, service, repository and response" width="100%">

- **Client (`client/`)**: React 19 + Vite 8 + Tailwind CSS 4 + React Router 7 + KaTeX + Vitest + React Testing Library.
- **Server (`server/`)**: Node.js 22+ + Express 5 + Mongoose 9 + Zod 4 + Pino + Cloudinary + Tesseract.js + Vitest + Supertest + `mongodb-memory-server`.

---

## Roles & Permissions

| Role | Access Scope |
| --- | --- |
| `STUDENT` | Practice & mock tests, active attempt recovery, results & solutions, leaderboards, profile, own notifications |
| `TEACHER` *(legacy alias: `REVIEWER`)* | Everything in Student + Question Studio (draft/edit own questions, submit for review), own Passages, chapters in assigned subjects, per-test analytics, scoped overview/audit |
| `ADMIN` | Everything in Teacher + approve/reject/archive questions, manage lower roles (`STUDENT`/`TEACHER`), user & result CSV exports, exams & blueprints |
| `SUPER_ADMIN` | Full platform control: promote/demote `ADMIN`/`SUPER_ADMIN` (last-Super-Admin protected), platform settings (`maintenanceMode`, `registrationOpen`, `allowSelfApprove`, `hideLeaderboardNames`), Audit CSV export, official syllabus sync |

---

## Environment Variables (`server/.env`)

Copy `server/.env.example` to `server/.env` and configure:

| Variable | Required | Default | Purpose |
| --- | --- | --- | --- |
| `MONGODB_URI` | Yes | — | MongoDB Atlas or local connection URI |
| `JWT_ACCESS_SECRET` | Yes | — | Random secret (`>= 16` chars) for access tokens |
| `JWT_REFRESH_SECRET` | Yes | — | Random secret (`>= 16` chars) for refresh tokens |
| `CLIENT_URL` | Yes | `http://localhost:5173` | Comma-separated allowed frontend origins |
| `SUPER_ADMIN_EMAILS` | Recommended | `""` | Comma-separated verified emails eligible for Super Admin bootstrap (`ADMIN_EMAILS` kept as deprecated alias) |
| `JWT_ACCESS_EXPIRES_IN` | No | `15m` | Access token & cookie TTL |
| `JWT_REFRESH_EXPIRES_IN` | No | `30d` | Refresh token, cookie & `AuthSession` TTL |
| `MAX_SESSIONS_PER_USER` | No | `10` | Max concurrent active sessions per account |
| `ENABLE_CAPACITOR_ORIGINS` | No | `false` | Allow `capacitor://localhost` when building native Android wrapper |
| `OCR_CONCURRENCY` | No | `1` | Concurrent OCR jobs (keep `1` on 512 MB RAM hosts) |
| `OCR_MEMORY_LIMIT_MB` | No | `400` | Production only: above this RSS the server frees idle OCR workers and refuses new OCR jobs (protects the 512 MB Render limit) |
| `EMAIL_SENDER_OTP_KEY` | For OTP | `""` | Hosted Zero-Proxy OTP API key |
| `EMAIL_SENDER_OTP_BASE` | No | `https://email-sender-vercel-otp.vercel.app/api/v1/otp` | Hosted OTP base URL |
| `APP_DOMAIN` | For OTP | `localhost` | Verified app domain for OTP emails |
| `SYNC_VERIFY_TOKEN` | Optional | `""` | Token served at `/.well-known/sync-verify.txt` |
| `CLOUDINARY_CLOUD_NAME` / `API_KEY` / `API_SECRET` | Optional | `""` | Cloudinary credentials for question & solution images |
| `ERROR_WEBHOOK_URL` | Optional | `""` | Webhook URL receiving JSON alerts on unhandled 5xx errors |

---

## Commands

```bash
# Install workspace dependencies
pnpm install

# Development (client + server)
pnpm dev

# Production build (builds client/dist served by Express)
pnpm build

# Run full test suites
pnpm --filter server test
pnpm --filter client test

# Database utilities
pnpm --filter server run sync:indexes     # Sync all 18 Mongoose model indexes
pnpm --filter server run seed:admin       # Bootstrap initial Super Admin account
pnpm --filter server run seed:subjects    # Seed official subjects & chapters
pnpm --filter server run seed:blueprints  # Seed JEE / NEET / WBJEE / Board blueprints
pnpm --filter server run migrate:fun-arenas  # Backfill Fun Arenas from existing Non-Academic questions (idempotent)
pnpm --filter server run migrate:onboarding  # Grandfather existing users into onboarding.complete (idempotent)
```

---

## Deployment (Render Free Tier)

1. Set **Build Command**: `pnpm install && pnpm build`
2. Set **Start Command**: `pnpm --filter server start`
3. Configure the environment variables listed above in Render's Environment tab.
4. Run post-deploy migrations & index sync once after deploying:
   - `pnpm --filter server run sync:indexes`
   - `pnpm --filter server run migrate:fun-arenas`
   - `pnpm --filter server run migrate:onboarding`
5. Verify `/api/v1/health` returns `200 OK` with `"status": "ok"` and `"dbPingOk": true`.

> Note on unused OpenAPI packages: `swagger-jsdoc` and `swagger-ui-express` remain listed in `server/package.json` without a mounted `/api/docs` route to avoid forcing lockfile regeneration on mobile environments; they can be safely removed with `pnpm --filter server remove swagger-jsdoc swagger-ui-express` whenever convenient.
