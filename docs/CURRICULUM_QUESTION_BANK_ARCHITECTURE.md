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
- **Historical Safety**: Removing a chapter in a newer syllabus version or unmapping a question **never deletes** the canonical question or breaks historical student attempts and results.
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

## 4. Day-to-Day Admin Workflows (`/admin/curriculum`)

### How to Add a New Board
1. Go to **Admin Console → Boards & Curriculum → Boards & Sessions**.
2. Fill in Full Board Name, Unique Code (e.g., `ICSE`), State (leave blank for national boards), and Board Type.
3. Click **Create Board**. No code change is required.

### How to Add a New Class, Session, or Curriculum Version
1. Add the **Academic Session** (e.g., `2027-28`) under **Boards & Sessions**.
2. Under **Curriculum Versions**, choose **Board + Class + Academic Session**.
3. Optionally choose **Clone Subjects & Chapters From** to copy an existing version into a new **Draft**.
4. Add or update **Curriculum Subjects** and **Curriculum Chapters** (with topics) inside the Draft.

### How to Revise a Syllabus Without Deleting Old Data
1. Published curriculum versions are **immutable**—you can never silently overwrite them.
2. Create a new **Draft** version for the same Board + Class + Session (cloning from the active version).
3. Edit subjects/chapters in the Draft.
4. Use **Compare Versions** to review added, removed, renamed, reordered, and manual-review items.
5. Click **Publish**. Qurix automatically marks the older published version as **Superseded** while preserving all historical attempts, tests, and mappings.

### How to Map One Question to Multiple Boards
1. Open **Admin Console → Boards & Curriculum → Central Question Mapper**.
2. Search and select a canonical question on the left.
3. Select a **Curriculum Version → Subject → Chapter** and click **Map to Selected Curriculum**.
4. Repeat for any additional board/class. Removing a mapping via **Unmap** never deletes the canonical question.

---

## 5. Safe Migration for Existing 200+ Questions

Run the idempotent migration script from the `server` directory:

```bash
# 1. Sync MongoDB indexes for all models (including the 8 new curriculum models)
pnpm --filter server run sync:indexes

# 2. Preview migration counts without writing anything
node server/scripts/migrate-curriculum-question-bank.js --dry-run

# 3. Execute idempotent migration (seeds WBBSE/WBCHSE/CBSE/CISCE, Classes 6-12, 2026-27,
#    and maps existing WBCHSE 11/12, CBSE 12, JEE/WBJEE/NEET questions non-destructively)
pnpm --filter server run migrate:curriculum
```

- Legacy fields (`subjectId`, `chapterId`, `academic.classLevels`, `academic.examIds`, `source.*`) are **100% preserved**.
- Existing Class 11–12 tests, blueprints, attempts, results, and Fun Arenas continue to work unchanged.
- Any untagged or ambiguous question is flagged in the migration report for manual admin review rather than guessed.

---

## 6. Key API Endpoints (`/api/v1/curriculum`)

- `GET /catalog` — Student-safe published Boards, Classes, Sessions, and Published Curriculum Versions.
- `GET/POST/PATCH /boards` — Manage education boards.
- `GET/POST/PATCH /classes` — Manage reusable classes (Classes 6–12+).
- `GET/POST/PATCH /sessions` — Manage academic sessions.
- `GET/POST/PATCH /versions`, `GET /versions/:id` — Manage curriculum versions (drafts hidden from students).
- `POST /versions/:id/status` — Safe lifecycle transitions (`UNDER_REVIEW`, `PUBLISHED`, `ARCHIVED`).
- `GET /versions/compare?baseVersionId=...&targetVersionId=...` — Structural diff between two versions.
- `GET/POST /versions/:id/subjects`, `GET/POST /versions/:id/chapters`, `PATCH /chapters/:chapterId` — Version-scoped syllabus tree.
- `GET/POST/DELETE /mappings/questions`, `POST /mappings/questions/bulk`, `PATCH /mappings/questions/:mappingId` — Canonical Question ↔ Curriculum mappings.
- `GET/POST/DELETE /mappings/exams` — Canonical Question ↔ Exam / Past-Paper mappings.


## Post-Audit Security & Lifecycle Guarantees

### Mapping Verification & Authorization
- `mappingStatus` (`ACTIVE`, `ARCHIVED`) and `verificationStatus` (`UNVERIFIED`, `VERIFIED`, `REJECTED`) are enforced independently on the backend.
- Creating a curriculum or exam mapping defaults to `UNVERIFIED`. Client payloads cannot forge `VERIFIED` or `REJECTED` unless the authenticated user holds `PERMISSIONS.QUESTION_MAP_VERIFY` (otherwise `403 Forbidden`).
- Student-facing practice queries (`test.service.js` and `question.service.js`) strictly require `mappingStatus: ACTIVE`, `verificationStatus: VERIFIED`, and a `PUBLISHED` curriculum version.

### Archival & History Retention (Zero Hard-Deletes)
- Unmapping a question (`DELETE /api/v1/curriculum/mappings/questions/:mappingId` or `/mappings/exams/:mappingId`) soft-archives the mapping (`ARCHIVED`, `archivedAt`, `archivedBy`, `archiveReason`) instead of deleting the record, preserving audit history and never touching the canonical `Question`.
- Partial unique indexes enforce uniqueness only on `ACTIVE` mappings so archived history stays intact while `POST .../restore` safely restores archived mappings.

### Student Profile Session & Curriculum Consistency
- `PATCH /api/v1/users/me` validates that `boardId`, `classId`, and `academicSessionId` strictly match the chosen `PUBLISHED` `CurriculumVersion`. Mismatched combinations or unpublished versions are rejected (`400`), and changing board/class/session automatically clears any stale `curriculumVersionId`.

### Blueprint & Competitive Exam Mapping Precedence
- Both blueprint-based and custom test generation use `resolveExamMappingClause`:
  1. `ACTIVE` + `VERIFIED` `QuestionExamMapping` records are eligible (`PAST_PAPER` enforced when `isPyq: true`).
  2. Explicitly `REJECTED`, `ARCHIVED`, or solely `UNVERIFIED` exam mappings override stale legacy `academic.examIds` / `source.examCode` so ineligible questions cannot leak into tests.
  3. Unmigrated questions without `QuestionExamMapping` records remain backward-compatible via legacy `academic.examIds` / `source.examCode`.

### Safe Class 10 Scaffolding
- `pnpm --filter server run seed:curriculum` creates idempotent **DRAFT** scaffolding for `WBBSE Class 10` and `CBSE Class 10` (`status: DRAFT`, zero invented chapters). Admins attach verified official syllabus documents in `/admin/curriculum` and add official subjects/chapters before publishing.
