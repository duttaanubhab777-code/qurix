# Qurix Phase 1 — Test & Verification Report

**Date**: 2026-12-12  
**Milestone**: Phase 1 — Security & RBAC Core (`A1–A13`, `§4.1–4.4`, `E1`, `E3`, `E6`, `D2`, `D9`)  
**Environment**: Node v22.14.0, pnpm 12.29.0, Vitest 5.1.0, MongoDB Memory Server 12.0.0 (MongoDB 8.3.16), Vite 8.3.8

---

## 1. Automated Verification Commands & Real Output

### 1.1 Server Test Suite
**Command**:
```bash
pnpm --filter server test
```
**Result**: **PASS** — `12 passed (12)` test files | `80 passed | 3 expected fail (83)` in `29.32s`

| Test File | Tests | Status | Notes |
| --- | --- | --- | --- |
| `tests/repro/p0-p1-bugs.repro.test.js` | 11 | 8 passed, 3 expected fail | **A1 (×2), A2, A3, A4, A5, A6, D2** flipped from `it.fails` → `it` and now PASS. **C1, C2, C3** remain `it.fails` for Phase 2. |
| `tests/integration/auth.test.js` | 7 | 7 passed | A2 register 404, login/me cookies & permissions, 45s refresh rotation grace + reuse rejection, `/auth/sessions` & `/auth/logout-all`, password change token invalidation, A8 anti-enumeration & non-overwrite, rate limiter 429. |
| `tests/integration/roles.test.js` | 37 | 37 passed | 32 unit cases for `canManageUser()`, SUPER_ADMIN promotion/tokenVersion bump, last-SUPER_ADMIN protection, session revocation, verified-only env bootstrap, A13 leaderboard staff/opt-out/anonymization. |
| `tests/integration/rbac.matrix.test.js` | 9 | 9 passed | Route × Role matrix (STUDENT/TEACHER/ADMIN/SUPER_ADMIN), settings & CSV audit export (SUPER_ADMIN only), A4 question ownership/re-review/self-approve/delete tiers, A6 `assignedSubjectIds`, E1 passage ownership, E3 result scope. |
| `tests/integration/security.test.js` | 4 | 4 passed | A10 CORS 403 & CSRF cross-site 403, A5 asset prefix/reference/ownership guard, maintenance mode 503 with admin/health bypass, `registrationOpen=false` 403. |
| `tests/integration/health.test.js` | 3 | 3 passed | Health probe, 401 auth guard, 404 handler (also verified fail-open when DB disconnected). |
| `tests/unit/*.test.js` (6 files) | 12 | 12 passed | `zero-proxy-otp`, `models`, `question-rules`, `ocr-parser`, `test-engine`, `constants`. |

### 1.2 Client Test Suite
**Command**:
```bash
pnpm --filter client test
```
**Result**: **PASS** — `1 passed (1)` test file | `5 passed (5)` in `600ms`

| Test File | Tests | Status | Notes |
| --- | --- | --- | --- |
| `src/tests/baseline.repro.test.jsx` | 5 | 5 passed | MathText XSS escape, **A11** `CodeImportTab` safe `<img>` data URL + `sanitizeSvgMarkup` stripping `<script>`/`<foreignObject>`/`onload`/`javascript:`, **A12** `LoginPage` `otp_error` whitelist, **E6** `ForgotPasswordPage` generic notice handling. |

### 1.3 Production Build
**Command**:
```bash
pnpm build
```
**Result**: **PASS** — `141 modules transformed` in `1.04s` (`dist/assets/index-DluSdnFQ.js` = `897.12 kB` raw / `261.61 kB` gzip; code-splitting scheduled for Phase 3).

---

## 2. Bugs Fixed in Phase 1
- **A1**: Removed env-email role downgrade in `auth.middleware.js`, `auth.service.js`, `role.middleware.js`; DB role is authoritative, env only bootstraps verified `SUPER_ADMIN`.
- **A2**: Removed unverified `POST /api/v1/auth/register`; registration goes exclusively through Zero-Proxy Hosted OTP.
- **A3**: Implemented `canManageUser()` hierarchy, self-role/status block, last-`SUPER_ADMIN` protection, and immediate session revocation (`tokenVersion` bump).
- **A4**: Enforced teacher ownership on question edits, re-review flip when editing `APPROVED`, blocked teacher review actions, blocked admin self-approve unless `allowSelfApprove=true`, tiered delete (teacher own draft / admin soft-archive / super-admin hard-delete).
- **A5**: Enforced `qurix/question-assets/` prefix, Question/Passage reference check (409), and `UploadAsset` ownership check on `DELETE /api/v1/uploads/asset`.
- **A6**: Enabled teachers to add chapters/topics with `assignedSubjectIds` scope enforcement.
- **A7**: Derived refresh cookie/session TTL from env (`ACCESS_TOKEN_TTL_MS`, `REFRESH_TOKEN_TTL_MS`), added 45s rotation grace window, `jti` uniqueness on refresh tokens, `MAX_SESSIONS_PER_USER` cap, `/auth/sessions`, `/auth/logout-all`.
- **A8**: Anti-enumeration generic 200 on forgot-password + non-overwrite of unexpired pending resets + session revocation on reset.
- **A9**: Mounted tiered rate limiters (`api`, `auth`, `forgotPassword`, `refresh`, `ocr`, `upload`, `testGenerate`, `attemptSave`) with IPv6-safe `ipKeyGenerator`.
- **A10**: CORS errors return 403 JSON (not 500), Capacitor origins opt-in via `ENABLE_CAPACITOR_ORIGINS`, report-only Helmet CSP, and `csrfOriginGuard` on unsafe methods.
- **A11**: Replaced `dangerouslySetInnerHTML` in `CodeImportTab.jsx` with sanitized `<img src={svgToSafeDataUrl(...)} />`.
- **A12**: Mapped `?otp_error=` to fixed error codes on server and strict whitelist on `LoginPage.jsx`.
- **A13**: Excluded staff roles and `leaderboardOptOut` users from leaderboard; added `hideLeaderboardNames` anonymization.
- **E1 / E3 / E6 / D2 / D9**: Teacher passage edit ownership (E1), teacher result view scope (E3), client forgot-password anti-enumeration UX (E6), `User.preferences` schema + persistence (D2), cookie `secure` flag fix (D9).

---

## 3. Not Verified in Sandbox (Honesty Note)
- Live Cloudinary deletion (mocked in tests via `cloudinary.mock.js`).
- Live external Email Sender Hosted OTP callback redirect (signature verification verified in `zero-proxy-otp.test.js`).
- Manual browser/mobile visual QA on Render deployment.
