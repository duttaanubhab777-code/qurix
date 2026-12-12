# QURIX — Phase 0 Audit & Baseline Report

**Date:** 2026-12-12  
**Baseline commit:** `baseline` (unmodified `qurix-main` snapshot)  
**Environment:** Node `v22.14.0`, pnpm `12.29.0`, MongoDB Memory Server `8.3.16`, Vite `8.3.8`, Vitest `5.1.0`

---

## 1. Baseline Metrics

| Metric | Baseline Value | Target (§6.4 / §10) | Status |
|---|---|---|---|
| Server unit + integration tests | 7 files, 15 passed (3.26 s) | Full §8.1 suite | Baseline recorded |
| Phase 0 P0/P1 repro tests (server) | 11/11 reproduced (`it.fails`) | 0 failing after Phase 1–2 | Harness added |
| Client tests | 0 before Phase 0 → 2 added (1 pass, 1 `it.fails` for A11) | Full §8.2 suite | Harness added |
| Client initial JS bundle | **894.87 kB** raw / **260.67 kB** gzip (single chunk) | ≤ 180 kB gzip | Exceeds budget (+80.67 kB gz) |
| Client CSS bundle | 114.30 kB raw / 21.75 kB gzip | Tokenized light+dark | Baseline recorded |
| `React.lazy(` route splits | `0` | All routes lazy | Confirmed (D1) |
| `dark:` theme classes | `0` | Full light/dark/system | Confirmed (D2) |
| `backdrop-blur` usages | `12` | Header & bottom nav only | Confirmed (D1) |
| `safe-area` / `prefers-reduced-motion` | `0` / `0` | Full support | Confirmed (D1) |
| `AdminPage.jsx` size | `2,199` lines | Split by module | Confirmed (D5) |
| Lighthouse mobile (4× CPU / Fast 4G) | Not measured in Phase 0 sandbox (no headless Chrome run yet) | ≥ 85 Perf | Deferred to Phase 3/7 |

---

## 2. Verification of Bug Register (§3)

### A. Authentication, Roles & Security
- **A1 [P0] CONFIRMED (Automated Repro)** — `auth.service.js` (`formatUserResponse`, `loginUser`) & `auth.middleware.js` downgrade any DB `ADMIN` not in `ADMIN_EMAILS` to `STUDENT` and persist it; DB `SUPER_ADMIN` in `ADMIN_EMAILS` is downgraded to `ADMIN`. `server/src/database/seeds/admin.seed.js` does not exist.
- **A2 [P0] CONFIRMED (Automated Repro)** — `POST /api/v1/auth/register` is publicly mounted and mints an `ADMIN` session with `isEmailVerified: false` when registering an `ADMIN_EMAILS` address.
- **A3 [P1] CONFIRMED (Automated Repro)** — `PATCH /api/v1/admin/users/:id/role` allows an `ADMIN` to change their own role; `PATCH /api/v1/admin/users/:id/status` allows an `ADMIN` to suspend a `SUPER_ADMIN`. No session revocation or `tokenVersion`.
- **A4 [P1] CONFIRMED (Automated Repro)** — `PATCH /api/v1/questions/:id/review` allows a `REVIEWER` to self-approve their own `PENDING_REVIEW` question.
- **A5 [P1] CONFIRMED (Automated Repro)** — `DELETE /api/v1/uploads/asset` passes arbitrary `publicId` (e.g. `qurix/answer-sheets/...`) directly to `cloudinary.uploader.destroy`.
- **A6 [P1] CONFIRMED (Automated Repro)** — `POST /api/v1/chapters` returns `403` for `REVIEWER`, even though the Studio exposes "+ Add Chapter".
- **A7 [P2] CONFIRMED (Code Inspection)** — `generateToken.js` / `auth.service.js` hardcode 30d refresh expiry while `render.yaml` sets `JWT_REFRESH_EXPIRES_IN=7d`; no `tokenVersion` or session revocation on password change.
- **A8 [P2] CONFIRMED (Code Inspection)** — `otp.service.js` returns 404 on unknown email and overwrites pending resets.
- **A9 [P2] CONFIRMED (Code Inspection)** — `apiRateLimiter` is exported in `rate-limit.middleware.js:27` and never mounted anywhere in `server/src/`.
- **A10 [P2] CONFIRMED (Code Inspection)** — `helmet({ contentSecurityPolicy: false })`, CORS errors fall through as 500, Capacitor localhost origins unconditionally allowed, no CSRF origin check.
- **A11 [P1] CONFIRMED (Automated Repro)** — `client/src/pages/Admin/CodeImportTab.jsx:781` uses `dangerouslySetInnerHTML={{ __html: it.questionMedia.svg }}`. `MathText.jsx` safely escapes HTML (verified by client test).
- **A12 [P3] CONFIRMED (Code Inspection)** — `LoginPage.jsx:27` reads arbitrary `otp_error` query param without whitelisting.
- **A13 [P3] CONFIRMED (Code Inspection)** — `analytics.service.js` does not exclude staff roles from leaderboards.

### B. Question Workflow, Uploads & Data Integrity
- **B1 [P0] CONFIRMED (Code Inspection)** — `AdminPage.jsx:966` calls `uploadApi.deleteAsset(publicId)` immediately on remove; server `cleanupReplacedAssets` has no cross-document reference check.
- **B2 [P1] CONFIRMED (Code Inspection)** — `updateQuestion` keeps `APPROVED` status live on edit; `AdminPage` forces `allowDuplicate: true` on edit.
- **B3 [P2] CONFIRMED (Code Inspection)** — `listQuestions` puts `$match` inside `$facet`.
- **B4 [P3] CONFIRMED (Code Inspection)** — `chapter.model.js` indexes `classLevel` instead of `classLevels`.
- **B5 [P2] CONFIRMED (Code Inspection)** — `saveSelectedCandidates` loops sequential single-question POSTs; no `POST /questions/bulk`.
- **B6 [P1] CONFIRMED (Code Inspection)** — `upload.service.js` reads embedded PDF text only (no scanned PDF fallback), spawns Tesseract per request without concurrency cap; `UploadBatch`/`UploadAsset` models in `upload.model.js` are unused.
- **B7 [P1] CONFIRMED (Code Inspection)** — `question-parser.js` (576 lines) has only 1 unit test (`ocr-parser.test.js`), no golden corpus, no per-field confidence scores.
- **B8–B11 [P2–P3] CONFIRMED (Code Inspection)** — Edit mode profile inference, role-blind `"APPROVED"` default, Smart Paste wiping assets, and catalogue limit truncation all present.
- **B12 [P2] CONFIRMED (Code Inspection)** — Multiple `.catch(() => {})` calls across `PracticePage.jsx:117`, `DashboardPage.jsx:26`, `ProfilePage.jsx:41`, `QuestionBankPage.jsx:107`.

### C. Tests, Attempts, Scoring & Gamification
- **C1 [P0] CONFIRMED (Automated Repro)** — `GET /api/v1/attempts/:id` returns `404`; `TestRunnerPage.jsx` relies solely on `location.state`.
- **C2 [P0] CONFIRMED (Automated Repro)** — 20 parallel `PUT /api/v1/attempts/:id/responses` requests across 10 questions fail with Mongoose `VersionError` and lose answers.
- **C3 [P1] CONFIRMED (Automated Repro)** — Concurrent `POST /api/v1/attempts/:id/submit` requests race on `Result.create` (duplicate key error on `attemptId`).
- **C4 [P2] CONFIRMED (Code Inspection)** — Countdown uses client `Date.now()`; auto-submit retries every second on error.
- **C5 [P2] CONFIRMED (Code Inspection, device check pending)** — `requestFullscreen` has `0` hits; blur/visibility listeners re-register on `strikes` and lack camera-open suppression.
- **C6–C10 [P2–P3] CONFIRMED (Code Inspection)** — Stale closure on camera upload, `timeSpentSec` overwrite, no expired-attempt sweeper, `attemptNumber` race, `PARTIAL` counted as correct.
- **C11 [P2] CONFIRMED (Code Inspection)** — `weeklyPoints` is incremented in `points.service.js:151` and never reset; `getStudentOverview` caps recent results at 50.
- **C12 [P1] CONFIRMED (Code Inspection)** — Server has Exams/Blueprints/Manual Tests/Passages APIs with no Admin UI.

### D. Client Architecture, UX & Performance
- **D1 [P1] CONFIRMED** — 0 `React.lazy`, 894.87 kB single JS chunk, no ErrorBoundary, no SW, 12 `backdrop-blur`, 0 `safe-area`, 0 `prefers-reduced-motion`.
- **D2 [P1] CONFIRMED (Automated Repro)** — `user.validator.js` accepts `preferences: { language, theme }`, `user.service.js` assigns it, but `user.model.js` lacks `preferences`, so Mongoose strict mode silently drops it.
- **D3–D7 [P1–P3] CONFIRMED (Code Inspection)** — Toast timer reset, duplicate Modal/PopupSelect scroll-lock, 2,199-line `AdminPage.jsx`, 6 cramped mobile nav tabs with raw `REVIEWER`, 45 s global axios timeout.
- **D8 [P2] PARTIAL** — Thin test coverage & missing `admin.seed.js` **CONFIRMED**. However, `subjects.seed.js` and `exam-blueprints.seed.js` **DO** contain `isDirectRun` execution guards and can run standalone (**NOT REPRODUCED** as broken).
- **D9 [P3] CONFIRMED (Code Inspection)** — `generateToken.js:29` hardcodes `secure: true` unconditionally.

---

## 3. New Findings Discovered in Phase 0 (E-Series)

| ID | Sev | Location | Finding | Planned Phase |
|---|---|---|---|---|
| **E1** | P2 | `server/src/services/passage.service.js:162,190,218` | `updatePassage` has no `createdBy` ownership check for `REVIEWER`/`TEACHER` (any reviewer can edit any passage). Both `updatePassage` and `deletePassage` destroy Cloudinary assets without cross-document reference counting (same class as B1). | Phase 1 (ownership) + Phase 2 (ref-count) |
| **E2** | P2 | `server/src/services/blueprint.service.js:96,141` | `deleteBlueprint` deletes blueprints without checking if `Test` documents reference `blueprintId` (unlike `deleteExam`). `updateBlueprint` does not check duplicate `(code, version)` before saving. | Phase 2 |
| **E3** | P2 | `server/src/services/result.service.js:9,42` | `getResultById` treats any `REVIEWER` as `isPrivileged`, allowing a teacher to view **any** student's result on **any** test rather than only tests they created/own (violates §4.2 matrix). | Phase 1 |
| **E4** | P2 | `client/src/pages/Admin/GradingTab.jsx:84,89` | Label displays `Max {q.marks?.positive ?? 5}` while input sets `max={q.marks?.positive ?? 20}`; no client-side clamping or teacher feedback field. | Phase 5 |
| **E5** | P2 | `client/src/pages/Dashboard/DashboardPage.jsx:26`, `ProfilePage.jsx:41`, `QuestionBankPage.jsx:107` | Silent `.catch(() => {})` swallows API failures on initial load (extends B12 beyond `PracticePage`). | Phase 4 / Phase 5 |
| **E6** | P3 | `client/src/pages/ForgotPassword/ForgotPasswordPage.jsx:28-32` | Throws an error if `verifyUrl` is absent; must be updated alongside A8 so anti-enumeration generic responses render cleanly. | Phase 1 / Phase 3 |
| **E7** | P3 | `server/package.json` & `server/src/app.js` | `swagger-jsdoc` and `swagger-ui-express` are installed in `server/package.json` but never mounted anywhere in `server/src/` (confirmed §7 item 10). | Phase 7 |
