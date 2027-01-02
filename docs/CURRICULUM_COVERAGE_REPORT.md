# Qurix — Multi-Board Curriculum Coverage & Source Verification Report

This report records the verified state of seeded curriculum data in Qurix after removing automatic publication of unverified legacy-derived curricula. **No syllabus chapters or topics have been fabricated**, and **zero curriculum versions are currently marked officially verified against official board circulars/PDFs**.

## 1. Seeded Curriculum Inventory (`seed:curriculum` Baseline)

Verified against an isolated in-memory MongoDB run (`seedSubjectsAndChapters` + `seedExamsAndBlueprints` + `seedCurriculumBaseline`):

- **Boards seeded (`4`)**: `WBBSE`, `WBCHSE`, `CBSE`, `CISCE`
- **Classes seeded (`7`)**: Class `6`, Class `7`, Class `8`, Class `9`, Class `10`, Class `11`, Class `12`
- **Academic Sessions seeded (`1`)**: `2026-27` (code `2026_27`, `isDefault: true`)
- **Legacy Catalogue Baseline**: `10` subjects, `83` chapters, `8` exams
- **Published Curriculum Versions**: `0` (all seeded versions start in `DRAFT` until an Admin attaches official source evidence and publishes)

## 2. Board × Class × Session Coverage Matrix (`2026-27`)

| Board | Class | Session | Version Status | Subjects | Chapters | Topics | Data Provenance | Official Source Verification |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: | :--- | :--- |
| **WBCHSE** | 11 | `2026-27` | `DRAFT` | 4 | 42 | 196 | Legacy shared Class 11 catalogue (`seedVersionFromLegacyCatalogue`) | `UNVERIFIED` — placeholder board URL (`https://wbchse.wb.gov.in`); requires official WBCHSE Class 11 circular/PDF verification |
| **WBCHSE** | 12 | `2026-27` | `DRAFT` | 4 | 41 | 184 | Legacy shared Class 12 catalogue (`seedVersionFromLegacyCatalogue`) | `UNVERIFIED` — placeholder board URL (`https://wbchse.wb.gov.in`); requires official WBCHSE Class 12 circular/PDF verification |
| **CBSE** | 12 | `2026-27` | `DRAFT` | 4 | 41 | 184 | Identical legacy shared Class 12 catalogue (same 41 chapters as WBCHSE 12) | `UNVERIFIED` — placeholder board URL (`https://www.cbse.gov.in`); must be reconciled against official CBSE Class 12 syllabus PDF before publishing |
| **WBBSE** | 10 | `2026-27` | `DRAFT` | 0 | 0 | 0 | Empty draft scaffold (`WBBSE Class 10 Madhyamik (2026-27) v1 [Draft]`) | `UNVERIFIED` — placeholder board URL (`https://wbbse.wb.gov.in`); official subjects & chapters not yet ingested |
| **CBSE** | 10 | `2026-27` | `DRAFT` | 0 | 0 | 0 | Empty draft scaffold (`CBSE Class 10 (2026-27) v1 [Draft]`) | `UNVERIFIED` — placeholder board URL (`https://cbseacademic.nic.in`); official subjects & chapters not yet ingested |
| **WBBSE** | 6–9 | `2026-27` | *Not seeded* | — | — | — | Not created | Blocked on official WBBSE syllabus documents |
| **CBSE** | 6–9, 11 | `2026-27` | *Not seeded* | — | — | — | Not created | Blocked on official CBSE syllabus documents |
| **CISCE** | 6–12 | `2026-27` | *Not seeded* | — | — | — | Not created | Blocked on official CISCE (ICSE/ISC) syllabus documents |

## 3. Publish Readiness & Verification Blockers

The backend publish gate (`evaluateCurriculumPublishReadiness` in `server/src/services/curriculum.service.js`) enforces the following before any `CurriculumVersion` can transition to `PUBLISHED`:

1. At least **1 active `CurriculumSubject`**.
2. At least **1 active `CurriculumChapter`**.
3. At least **1 official `sourceReferences` entry** containing:
   - non-empty `title`,
   - non-empty `issuingAuthority`, and
   - at least one of: valid `http(s)` `url`, `documentCode`, or valid `http(s)` `documentAssetUrl`.
4. Only `ADMIN` or `SUPER_ADMIN` (`PERMISSIONS.CURRICULUM_PUBLISH`) can publish.

### Current Blockers Requiring External Action

- **Official Syllabus Ingestion**: Official board PDFs/circulars (WBCHSE, WBBSE, CBSE, CISCE) must be obtained, reviewed, and entered with real circular/document codes, effective dates, and `retrievedAt` timestamps.
- **Board-Specific Differentiation**: `CBSE Class 12 (2026-27)` currently shares the legacy 41-chapter list with `WBCHSE Class 12 (2026-27)`. An academic admin must verify chapter/topic alignment for each board separately before publishing.
- **Mapping Verification**: Auto-migrated `QuestionCurriculumMapping` and `QuestionExamMapping` records are created as `UNVERIFIED` (`mappingSource: "MIGRATION"`). Reviewers/Admins with `QUESTION_MAP_VERIFY` must verify mappings before student-facing curriculum tests can select those questions.
