# Qurix — Multi-Board Curriculum, Examination & Central Question Bank Architecture

This guide explains how Qurix organizes multiple education boards (WBBSE, WBCHSE, CBSE, CISCE/ICSE, etc.), classes (Classes 6–12+), academic sessions, syllabus revisions, examination types, and one reusable **Central Question Bank**.

---

## 1. Core Concepts (Beginner-Friendly)

| Concept | What It Represents | Examples |
| :--- | :--- | :--- |
| **Board** | An official education board or council. | WBBSE, WBCHSE, CBSE, CISCE (ICSE/ISC) |
| **Class / Grade** | A reusable grade level shared across all boards. | Class 6, Class 7, ..., Class 10, Class 11, Class 12 |
| **Academic Session** | A school/academic year period. | `2026-27`, `2027-28` |
| **Curriculum Version** | A specific official syllabus revision for one **Board + Class + Academic Session**. | `WBCHSE Class 12 (2026-27) v1`, `WBBSE Class 10 (2026-27) v2 (Corrigendum)` |
| **Examination Type** | An exam format/category independent from a syllabus. | Board Exam, Unit Test, Pre-Board, JEE Main, NEET UG, WBJEE, Olympiad |
| **Central Question Bank** | One single canonical `Question` collection shared across every board, class, and exam. | A single Optics question stored once with its LaTeX, options, diagrams, and solution. |
| **Question-Curriculum Mapping** | Links a canonical question to a specific `CurriculumVersion → CurriculumSubject → CurriculumChapter → Topic`. | Same question mapped to WBBSE Class 10 *Physical Science → Light* AND CBSE Class 10 *Science → Light - Reflection & Refraction*. |
| **Question-Exam Mapping** | Links a canonical question to an `Exam` with an explicit role (`SYLLABUS_ELIGIBLE`, `PAST_PAPER`, `PRACTICE_POOL`, `COMPETITIVE_TAG`). | Question tagged as `JEE_MAIN` `PAST_PAPER` (2025, Shift 1). |

---

## 2. Why One Central Question Bank?

- **Zero Duplication**: Fixing a typo, diagram, or LaTeX formula updates the question everywhere it is used.
- **Cross-Board Reuse**: One question can belong to WBBSE Class 10, CBSE Class 10, and Olympiad practice at the same time—even under different subject and chapter names.
- **Historical Safety**: Removing a chapter in a newer syllabus version or unmapping a question **never deletes** the canonical question or breaks historical student attempts, test snapshots, and results.
- **Competitive Exam Independence**: JEE, NEET, WBJEE, and Olympiad questions use `QuestionExamMapping` and are never forced into a school-board curriculum.

---

## 3. Data Model Overview

```text
Board ──┐
Class ──┼──► CurriculumVersion (DRAFT → UNDER_REVIEW → PUBLISHED → SUPERSEDED / ARCHIVED)
Session ┘        │
                 ├──► CurriculumSubject (board-specific names/codes/categories)
                 │        │
                 │        └──► CurriculumChapter (embedded topics, order, term, weightage)
                 │                  │
                 └──────────────────┴──► QuestionCurriculumMapping ──► Question (Canonical Central Bank)
                                                                            ▲
Exam (Board / School / Competitive) ───► QuestionExamMapping ───────────────┘
```

---

## 4. Curriculum Version Lifecycle & Official Source Requirements

Every `CurriculumVersion` follows a strict state machine enforced on the server:

- **`DRAFT`**: Editable working revision. Hidden from students.
- **`UNDER_REVIEW`**: Submitted for academic review via `POST /api/v1/curriculum/versions/:id/status` (or **Submit for Review** in `/admin/curriculum`). Hidden from students.
- **`PUBLISHED`**: Active student-visible syllabus. **Immutable**—subjects, chapters, and metadata cannot be edited in place. Publishing a newer version for the same `Board + Class + Academic Session` automatically marks the prior `PUBLISHED` version as `SUPERSEDED`.
- **`SUPERSEDED`**: Replaced by a newer published version. Preserved for historical tests, attempts, and audits.
- **`ARCHIVED`**: Retired version. A version that has ever been published (`publishedAt != null`) **cannot** transition back to `DRAFT`; admins must clone a new draft revision instead.

### Mandatory Publish Readiness Checks

Before a `CurriculumVersion` can move to `PUBLISHED`, `evaluateCurriculumPublishReadiness` requires:
1. At least **one active `CurriculumSubject`**.
2. At least **one active `CurriculumChapter`**.
3. At least **one official `sourceReferences` entry** with a non-empty `title`, `issuingAuthority`, and at least one verifiable locator (`http://`/`https://` `url`, `documentCode`, or `http://`/`https://` `documentAssetUrl`).
4. Unsafe URL schemes (`javascript:`, `data:`, etc.) are rejected by both backend Zod validation and the Admin UI.
5. `seed:curriculum` never auto-publishes legacy-derived or empty scaffold versions—all seeded versions start in `DRAFT` with `UNVERIFIED` source references until an Admin attaches official evidence and publishes. See `docs/CURRICULUM_COVERAGE_REPORT.md` for the current board/class inventory.

---

## 5. Verification Lifecycle & Permissions (RBAC)

- `mappingStatus` (`ACTIVE`, `ARCHIVED`) and `verificationStatus` (`UNVERIFIED`, `VERIFIED`, `REJECTED`) are tracked independently on both `QuestionCurriculumMapping` and `QuestionExamMapping`.
- Every mapping records `mappingSource` (`MANUAL`, `MIGRATION`, or `BULK_IMPORT`), `verificationNote`, `verifiedBy`, and `verifiedAt`.
- **Who can create mappings**: Users with `PERMISSIONS.QUESTION_MAP_MANAGE` (Teachers/Admins). New mappings default to `UNVERIFIED`.
- **Who can approve/reject mappings**: Only users with `PERMISSIONS.QUESTION_MAP_VERIFY` (Admins/Super Admins). Client payloads attempting to forge `VERIFIED` or `REJECTED` without this permission receive `403 Forbidden`.
- **Archived mappings**: Unmapping soft-archives the record (`mappingStatus: ARCHIVED`, `archivedAt`, `archivedBy`, `archiveReason`) without hard-deleting or touching the canonical `Question`. Changing `verificationStatus` on an archived mapping is blocked unless it is restored first. Partial unique indexes enforce uniqueness only among `ACTIVE` mappings so historical archived mappings stay intact.
- **Student eligibility**: Student-facing test generation (`test.service.js`) and question queries (`question.service.js`) strictly require:
  - `Question.status === "APPROVED"` (non-deleted),
  - `mappingStatus === "ACTIVE"`,
  - `verificationStatus === "VERIFIED"`, and
  - `CurriculumVersion.status === "PUBLISHED"`.

---

## 6. Day-to-Day Admin Workflows (`/admin/curriculum`)

### How to Add a New Board, Class, Session, or Curriculum Version Safely
1. Open **Admin Console → Boards & Curriculum → Boards & Sessions** to create a Board (full name, unique code, state/national type, `http(s)` website URL) or Academic Session (`2027-28`). No code change is required.
2. Under **Curriculum Versions**, select **Board + Class + Academic Session** (and optionally clone from an existing version) to create a new **`DRAFT`**.
3. Attach official `sourceReferences` (title, issuing authority, official `http(s)` URL / circular code, retrieved date).
4. Add or refine **Curriculum Subjects** and **Curriculum Chapters** (with topics) inside the Draft.
5. Use **Compare Versions** to inspect added, removed, renamed, reordered subjects/chapters/topics (including `topicChanges.renamed` and `subjectChanges.needsManualReview` flags).
6. Click **Submit for Review**, confirm all **Publish Readiness** checks pass, and click **Publish**.

### How to Map One Question to Multiple Boards Without Duplicating It
1. Open **Admin Console → Boards & Curriculum → Central Question Mapper**.
2. Search and select a canonical question on the left.
3. Select a **Curriculum Version → Subject → Chapter** (and optional topic) and click **Map to Selected Curriculum**.
4. Repeat for any additional board/class or add an **Exam Mapping** (`SYLLABUS_ELIGIBLE`, `PAST_PAPER` with `examYear`/`shift`, `PRACTICE_POOL`, `COMPETITIVE_TAG`).
5. A staff member with `QUESTION_MAP_VERIFY` verifies the mapping (`VERIFIED`) to make it eligible for student tests.

> **CLI-Only Operations**: Bulk legacy migration (`migrate-curriculum-question-bank.js`) and database index synchronization (`sync:indexes`) are intentionally CLI-only so operators can run dry-runs, inspect JSON reports, and take MongoDB backups before writing to production.

---

## 7. Legacy Compatibility & Test-Generation Precedence

Both blueprint-based and custom test generation (`server/src/services/test.service.js`) and question listing (`server/src/services/question.service.js`) follow an explicit precedence policy:

1. **Curriculum-scoped tests (`curriculumVersionId` provided)**:
   - Strictly require a `PUBLISHED` `CurriculumVersion` (for non-staff) and validate that `boardId`, `classId`, `academicSessionId`, `curriculumSubjectIds`, and `curriculumChapterIds` belong to that version.
   - Only `ACTIVE` + `VERIFIED` `QuestionCurriculumMapping` records are eligible. Generated `Test.questionSnapshots` preserve `curriculumMappingId` alongside `questionId`.
2. **Exam & Blueprint tests (`resolveExamMappingClause`)**:
   - **Eligible mapped branch**: Questions with an `ACTIVE` + `VERIFIED` `QuestionExamMapping` matching `examId` (and `examRole: PAST_PAPER` when `isPyq: true`, plus `examYear` when `years` are specified—never matching `examYear: null`).
   - **Explicit override**: If a question has any `QuestionExamMapping` for that exam that is `REJECTED`, `ARCHIVED`, or solely `UNVERIFIED`, it is **blocked** from falling back to stale legacy `academic.examIds` / `source.examCode`.
   - **Legacy fallback**: Unmigrated questions with **zero** `QuestionExamMapping` records for that exam continue to match legacy `academic.examIds` / `source.examCode` (and `source.isPyq` / `source.year` for PYQ filters), preserving 100% compatibility for existing Class 11–12 tests, attempts, results, and Fun Arenas.
3. **Student Profile Consistency**:
   - `PATCH /api/v1/users/me` enforces `ACTIVE` board/class, `ACTIVE`/`UPCOMING` session, and strict `boardId`/`classId`/`academicSessionId` agreement with any chosen `PUBLISHED` `CurriculumVersion`.

---

## 8. Safe Migration, Backup & Recovery Procedure

### Mandatory Pre-Migration Precautions
1. **Take a full MongoDB backup (`mongodump` or Atlas snapshot)** before running any write migration on staging or production.
2. **Never run a live migration without a clean `--dry-run` first.**
3. **Environment requirements**: `MONGODB_URI` pointing to the target database (no extra curriculum-specific env vars are required).

### Execution Steps (Run from Repository Root or `server/`)

```bash
# 1. Sync MongoDB indexes for all models (including partial unique indexes on mappings)
pnpm --filter server run sync:indexes

# 2. Preview migration counts & unresolved items (GUARANTEED ZERO DB WRITES)
node server/scripts/migrate-curriculum-question-bank.js --dry-run

# 3. Execute idempotent migration after reviewing dry-run output and taking a DB backup
pnpm --filter server run migrate:curriculum
```

### Migration Safety Guarantees
- **No Auto-Trust (`UNVERIFIED` Policy)**: All auto-migrated `QuestionCurriculumMapping` and `QuestionExamMapping` records are created with `verificationStatus: "UNVERIFIED"`, `verifiedBy: null`, `verifiedAt: null`, `mappingSource: "MIGRATION"`, and legacy provenance notes.
- **Preserves Existing Verified Mappings**: Re-running the migration is idempotent and never downgrades or overwrites already-`VERIFIED` mappings.
- **Zero Legacy Destruction**: Existing `Question` fields (`subjectId`, `chapterId`, `academic.*`, `source.*`), `Test` snapshots, `Attempt`, and `Result` documents are untouched.
- **Structured Reporting & Error Isolation**: The JSON report includes `unresolvedByReason`, `sampleUnresolved`, `skippedCount`, `failedCount`, and `sampleFailures`. Per-record errors are isolated and set a non-zero exit code (`process.exitCode = 1`) if `failedCount > 0`.

### Rollback / Recovery Plan
- Because the migration only creates new `DRAFT` curriculum structures and `UNVERIFIED` mappings with `mappingSource: "MIGRATION"` (without mutating `Question`, `Test`, `Attempt`, or `Result`), rollback is non-destructive:
  1. Restore from the pre-migration MongoDB snapshot, **or**
  2. Delete only `mappingSource: "MIGRATION"` + `verificationStatus: "UNVERIFIED"` records from `questioncurriculummappings` and `questionexammappings` (leaving any manually created or verified mappings intact).

---

## 9. Key API Endpoints (`/api/v1/curriculum`)

- `GET /catalog` — Student-safe active Boards, Classes, Sessions, and `PUBLISHED` Curriculum Versions.
- `GET/POST/PATCH /boards` — Manage education boards.
- `GET/POST/PATCH /classes` — Manage reusable classes (Classes 6–12+).
- `GET/POST/PATCH /sessions` — Manage academic sessions.
- `GET/POST/PATCH /versions`, `GET /versions/:id` — Manage curriculum versions (staff receive `publishValidation`; students only see `PUBLISHED`).
- `POST /versions/:id/status` — Safe lifecycle transitions (`UNDER_REVIEW`, `PUBLISHED`, `ARCHIVED`).
- `GET /versions/compare?baseVersionId=...&targetVersionId=...` — Structural diff (subjects, chapters, topics, renames, manual-review flags).
- `GET/POST /versions/:id/subjects`, `GET/POST /versions/:id/chapters`, `PATCH /chapters/:chapterId` — Version-scoped syllabus tree.
- `GET/POST/DELETE /mappings/questions`, `POST /mappings/questions/bulk`, `PATCH /mappings/questions/:mappingId`, `POST /mappings/questions/:mappingId/restore` — Canonical Question ↔ Curriculum mappings.
- `GET/POST/DELETE /mappings/exams`, `PATCH /mappings/exams/:mappingId`, `POST /mappings/exams/:mappingId/restore` — Canonical Question ↔ Exam / Past-Paper mappings.
