# QURIX — Phase 0 Test Report

**Phase:** Phase 0 — Audit & Baseline (No application behavior changes)  
**Date:** 2026-12-12  

## Commands Executed

### 1. Server Test Suite
```bash
pnpm --filter server test
```
**Result:** PASSED (`8 test files passed`, `15 passed | 11 expected fail (26)`, Duration `6.63s`).

| Bug ID | Test Name | Status in Baseline |
|---|---|---|
| A1 | DB ADMIN not in ADMIN_EMAILS should NOT be downgraded on login | Expected fail (CONFIRMED) |
| A1 | DB SUPER_ADMIN in ADMIN_EMAILS should remain SUPER_ADMIN | Expected fail (CONFIRMED) |
| A2 | Direct POST /auth/register must NOT mint unverified ADMIN | Expected fail (CONFIRMED) |
| A3 | ADMIN must NOT change own role or suspend SUPER_ADMIN | Expected fail (CONFIRMED) |
| A4 | REVIEWER must NOT self-approve own question | Expected fail (CONFIRMED) |
| A5 | DELETE /uploads/asset must reject non-question-asset publicIds | Expected fail (CONFIRMED) |
| A6 | REVIEWER/TEACHER should be allowed to add a chapter | Expected fail (CONFIRMED) |
| C1 | GET /attempts/:id should return active attempt for reload recovery | Expected fail (CONFIRMED) |
| C2 | 20 parallel autosaves across 10 questions must lose zero answers | Expected fail (CONFIRMED) |
| C3 | Concurrent double-submit must be idempotent and never 500 | Expected fail (CONFIRMED) |
| D2 | PATCH /users/profile must persist preferences.theme & language | Expected fail (CONFIRMED) |

### 2. Client Test Suite
```bash
pnpm --filter client test
```
**Result:** PASSED (`1 test file passed`, `1 passed | 1 expected fail (2)`, Duration `611ms`).

| Bug ID | Test Name | Status in Baseline |
|---|---|---|
| A11 (safe check) | MathText escapes raw HTML/XSS payloads safely | PASSED |
| A11 | CodeImportTab must not inject raw SVG via dangerouslySetInnerHTML | Expected fail (CONFIRMED) |

### 3. Production Client Build
```bash
pnpm build
```
**Result:** PASSED (`vite v8.3.8`, 140 modules transformed, built in `1.01s`).
- `dist/assets/index-*.js`: **894.87 kB** (gzip: **260.67 kB**) — single unsplit bundle (exceeds 180 kB gz target).
- `dist/assets/index-*.css`: **114.30 kB** (gzip: **21.75 kB**).

## Not Verified in Phase 0
- **Lighthouse Mobile & 4× CPU Performance Profiling**: Headless Chromium/Lighthouse audit not yet run in Phase 0; will be measured and recorded during Phase 3 and Phase 7.
- **Physical Android Chrome / iOS Safari proctoring behavior (C5)**: Verified via code inspection; physical device verification noted for manual QA in Phase 7.
