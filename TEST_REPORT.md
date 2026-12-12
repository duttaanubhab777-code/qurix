# Qurix — Phase 2 Test & Verification Report

**Phase**: Phase 2 — Data Integrity & Reliability (`B1–B12`, `C1–C11`)  
**Git Tag**: `phase2-done` (base: `phase1-done`)  
**Runtime**: Node `v22.14.0` · `pnpm@12.29.0` · Vitest `v5.1.0` · Vite `v8.3.8` · `mongodb-memory-server`

---

## Commands Run & Verified Results

### 1. Server Test Suite
```bash
pnpm --filter server test
```
- **Result**: **16 / 16 test files passed · 102 / 102 tests passed** (0 failed, 0 skipped · Duration: `38.75s`)
- **New Phase 2 suites**:
  - `tests/integration/attempts.concurrency.test.js` — **6 / 6 passed** (`C1` recovery & RBAC, `C2` 50 parallel autosaves with 0 lost writes / 0 `VersionError`, stale `seq` rejection, invalid questionId/option rejection, bulk save, `C3` concurrent double-submit idempotency + safety-net response flush, `C8` lazy `sweepExpiredAttempts`, `C9` concurrent `startAttempt` duplicate-key recovery)
  - `tests/integration/questions-pipeline.test.js` — **4 / 4 passed** (`B1` Cloudinary asset ref-counting across questions, `B2`/`B3` teacher self-approval guard & indexed pagination without `$facet`, `B5` bulk create with per-item statuses & `Idempotency-Key` replay, `C6` per-question 5-sheet quota enforcement)
  - `tests/integration/gamification.test.js` — **4 / 4 passed** (`C10` `PARTIAL` tracked separately with `+1` pt vs `+2` pts for `CORRECT`, `C11` lazy IST ISO `weekKey` rollover & `WEEKLY` leaderboard filtering, `getStudentOverview` accurate `countDocuments` above 50 tests, atomic concurrent `$inc` point awards)
  - `tests/unit/parser.corpus.test.js` — **5 / 5 passed** (`B6` English, Bengali/Devanagari, LaTeX, PYQ tags, Roman numeral / answer-key / multi-column fixtures)
- **Regression suites**:
  - `tests/repro/p0-p1-bugs.repro.test.js` — **11 / 11 passed**
  - `tests/integration/rbac.matrix.test.js` — **9 / 9 passed**
  - `tests/integration/roles.test.js` — **37 / 37 passed**
  - `tests/integration/auth.test.js` — **7 / 7 passed**
  - `tests/integration/security.test.js` — **4 / 4 passed**
  - `tests/integration/health.test.js` — **3 / 3 passed**
  - Unit suites (`zero-proxy-otp`, `models`, `question-rules`, `ocr-parser`, `test-engine`, `constants`) — **12 / 12 passed**

### 2. Client Test Suite
```bash
pnpm --filter client test
```
- **Result**: **2 / 2 test files passed · 9 / 9 tests passed** (0 failed, 0 skipped · Duration: `1.38s`)
  - `src/tests/phase2-reliability.test.jsx` — **4 / 4 passed** (`C2` IndexedDB/localStorage outbox queue & replay, `C1` reload recovery, `C5` `beforeunload` guard, `B8` profile-driven question field visibility)
  - `src/tests/baseline.repro.test.jsx` — **5 / 5 passed**

### 3. Production Build
```bash
pnpm build
```
- **Result**: **PASSED** (`142 modules transformed`, `✓ built in 1.04s`, zero errors)

---

## Real Bugs Caught & Fixed During Phase 2 Verification
1. **MongoDB `arrayFilters` top-level key error in `atomicUpsertSingleResponse`** (`server/src/services/attempt.service.js`): Combining `"el.questionId"` and `$or` at the top level of an `arrayFilters` entry triggered `MongoServerError (code 9)` on `seq`-guarded autosaves. Wrapped inside `$and: [{ "el.questionId": qOid }, { $or: [...] }]`, after which all 50 parallel autosaves and safety-net submit flushes passed with zero lost writes.
2. **`Idempotency-Key` header forwarding on `POST /api/v1/questions/bulk`** (`server/src/controllers/question.controller.js`): Added header fallback alongside `req.validated.body.idempotencyKey` so both HTTP header and body idempotency keys work identically.

---

## What Was Not Verified in Sandbox
- Live Cloudinary uploads/deletes (no live Cloudinary credentials in sandbox; ref-counting & quota logic verified against MongoDB).
- Live Render/MongoDB Atlas stress test using `server/scripts/loadtest-attempts.js` (script is included and ready to run against a staging server via `BASE_URL=... node server/scripts/loadtest-attempts.js`).
- Real browser visual check on mobile viewport (client Vitest + jsdom + Vite production build verified).
