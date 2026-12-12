# Qurix — Phase 2 Migration & Index Notes

**Phase**: Phase 2 — Data Integrity & Reliability (`B1–B12`, `C1–C11`)

## 1. Environment Variables
No new required environment variables in Phase 2.

## 2. Database Indexes (Run Once After Deploy)
Phase 2 adds new indexes for indexed pagination (`B3`), asset reference counting (`B1`), chapter class-level filtering (`B7`), expired-attempt sweeping (`C8`), and student/weekly analytics (`C11`).

Run the existing idempotent index sync script once against your MongoDB database:
```bash
node server/scripts/sync-indexes.js
```

New / updated indexes covered:
- `Chapter`: `{ subjectId: 1, classLevels: 1 }` (`classLevels` array field added alongside legacy `classLevel` for backwards compatibility).
- `Question`: compound indexes on `{ status: 1, subjectId: 1, chapterId: 1, createdAt: -1 }`, `{ domain: 1, status: 1, difficulty: 1, type: 1 }`, and multikey indexes on `content.assets.publicId`, `options.content.assets.publicId`, `solution.assets.publicId`.
- `TestAttempt`: `{ state: 1, expiresAt: 1 }` and `{ userId: 1, state: 1, expiresAt: 1 }`.
- `Result`: `{ userId: 1, createdAt: -1 }`.

## 3. Backwards Compatibility Notes
- **Existing `TestAttempt` documents** without `responses[].seq`: handled seamlessly by `{ "el.seq": { $exists: false } }` in `atomicUpsertSingleResponse`.
- **Existing `Result` documents** without `partialCount`: defaults to `0` in Mongoose schema.
- **Existing `User` documents** without `gamification.weekKey`: lazily initialized on the next point award (`awardAttemptPoints`) using IST ISO week (`YYYY-Www`).
- **Existing `Chapter` documents** with only `classLevel` (string): supported alongside `classLevels` (array); no destructive migration required.
- **No cron job needed**: Expired `IN_PROGRESS` attempts (`C8`) and weekly points rollover (`C11`) are handled lazily on read/write (Render free-tier compatible).

## 4. Optional Load Test Script
To benchmark concurrent autosaves against a running staging/local server:
```bash
BASE_URL=http://localhost:5000 TEST_EMAIL=<email> TEST_PASSWORD=<password> TEST_ID=<testId> node server/scripts/loadtest-attempts.js
```
