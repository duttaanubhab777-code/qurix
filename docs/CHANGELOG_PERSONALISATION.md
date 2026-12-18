# Qurix Upgrade Changelog — Personalisation, Class Layer & Fun Arenas

## Overview
This release introduces a backward-compatible personalisation layer, first-class **Class 11 / Class 12** syllabus & blueprint filtering, **Fun Arenas & Spotlights** for Non-Academic trivia, a mandatory 4-step Student Onboarding wizard (`/welcome`), lightweight EN/BN i18n, and desktop/mobile UI polish.

---

## Backend (Phases B1–B5)

### B1 — Onboarding Metadata & Profile API
- Added `CLASS_LEVELS = ["11", "12"]` to `server/src/constants/exam.constants.js`.
- Added optional `onboarding: { complete, completedAt, version }` subdocument to `User` (`server/src/models/user.model.js`).
- Exposed `targetExamIds` and `onboarding` in `formatUserResponse` (`server/src/services/auth.service.js`).
- Added `GET /api/v1/users/me` and `PATCH /api/v1/users/me` aliases (`server/src/routes/user.routes.js`), validating `onboarding.complete` and populating `targetExamIds` with `category`.
- Added idempotent migration `server/scripts/migrate-onboarding-complete.js` (`pnpm --filter server run migrate:onboarding`) to grandfather existing users who already have `classLevels` or `targetExamIds`.

### B2 — Class-Level Filtering Across Blueprints, Catalogue & Tests
- Added optional `classLevels: [{ type: String, enum: ["11", "12"] }]` on `Blueprint` (`server/src/models/blueprint.model.js`) with support for `?classLevel=` and `?examIds=` filtering (`blueprint.validator.js`, `blueprint.service.js`).
- Seeded `classLevels` on official blueprints (`exam-blueprints.seed.js`).
- Added `filters.classLevels` and `filters.categorySlugs` to `Test` (`test.model.js`, `test.validator.js`).
- Updated `test.service.js`:
  - Blueprint generation intersects section chapters with requested/blueprint `classLevel` when applicable.
  - Custom Academic generation filters by `classLevels` while remaining backward-compatible with legacy untagged questions (`$or` fallback) and providing clear shortage hints.
  - Custom Non-Academic Fun Quiz supports multi-arena (`categorySlugs`) and Spotlight (`topicSlugs`, including `"__unsorted__"`) filtering.
- Added `GET /api/v1/subjects?classLevel=` and `GET /api/v1/chapters?subjectIds=` support.

### B3 — Fun Arenas & Spotlights
- Added `FunArena` model (`fun-arena.model.js`) with embedded `spotlights[]` (`slug`, `title`, `year`, `tagline`, `isActive`, `order`).
- Added full CRUD + live question-count aggregation (`fun-arena.validator.js`, `fun-arena.service.js`, `fun-arena.controller.js`, `fun-arena.routes.js`), soft-deleting referenced arenas/spotlights instead of orphaning questions.
- Added `POST /api/v1/questions/bulk-assign-spotlight` (pure re-tag, audited, preserves `APPROVED` status) and `"__unsorted__"` `topicSlug` filter in `question.service.js`.
- Fixed Mongoose 9 `strictPopulate` on `listQuestions` when querying `NonAcademicQuestion` documents.
- Added idempotent seed (`fun-arenas.seed.js`) and migration (`server/scripts/migrate-fun-arenas.js`, `pnpm --filter server run migrate:fun-arenas`) preserving all 20 existing `categorySlug: "marvel-studios"` questions without modification.

### B4 — Recommendations & Active Exams
- Added `GET /api/v1/exams?active=true` alias (`exam.validator.js`, `exam.service.js`).
- Added `GET /api/v1/users/me/recommendations` (`user.service.js`, `user.controller.js`, `user.routes.js`) returning personalized blueprints, weak chapters, and active Fun Arenas.

### B5 — Server Integration Tests
- Added 4 new Vitest integration test suites (`onboarding.test.js`, `class-filtering.test.js`, `fun-arenas.test.js`, `migrate-fun-arenas.test.js`).
- **Verified**: 54/54 test files, 212/212 server tests passing.

---

## Frontend (Phases F1–F5 + UI/UX)

### F1 — Student Profile Layer, Persona Tokens & Shared UI
- Created `funArena.api.js`; extended `user.api.js` (`updateMe`, `getRecommendations`) and `question.api.js` (`bulkAssignSpotlight`).
- Created `constants/labels.js` (`useLabels`), `constants/personas.js` (`PERSONA_CONFIGS`, `derivePersona`, `deriveTermsForClasses`, `orderSubjectsForPersona`), and `hooks/useStudentProfile.js`.
- Created `PreferenceBar.jsx`, `FunArenaPicker.jsx` (neon Fun Arena surface with live counts, Spotlights, Unsorted chip, Surprise Me), and `CommandPalette.jsx` (`Ctrl/⌘+K`).
- Appended late-block persona & Fun Arena CSS tokens to `client/src/styles/index.css` without altering the hex-only first `:root` light/dark blocks.

### F2 — Mandatory 4-Step Onboarding Wizard
- Created `client/src/pages/Onboarding/OnboardingPage.jsx` (Exams → Class → Language → Ready, with live EN/BN preview, keyboard shortcuts, `aria-live`, and sticky mobile CTA).
- Updated `ProtectedRoute.jsx` to redirect unboarded `STUDENT` accounts to `/welcome` while exempting staff (`ADMIN`, `SUPER_ADMIN`, `TEACHER`), `/welcome`, and active `/test/*` attempts.

### F3 — Personalised Pages & Admin Tools
- **AppLayout**: Wired `CommandPalette` (`Ctrl/⌘+K`) and `useStudentProfile()`.
- **DashboardPage**: Added `PreferenceBar`, persona hero subtitle, and "Recommended for you" snap carousel.
- **PracticePage**: Added `PreferenceBar`, profile defaults, persona subject ordering, **"For me" / "All exams"** blueprint scope toggle, class-filtered chapters, blueprint class badges, and `FunArenaPicker` in Fun mode.
- **QuestionBankPage**: Added Domain, Class, Fun Arena, and Spotlight (including `"Unsorted"`) filters, `"Reset to my defaults"`, and Admin multi-select **"Move to Spotlight…"** modal.
- **Admin Studio & Console**: Added `AdminFunArenasPage.jsx` (`/admin/fun-arenas`), upgraded `SyllabusSection.jsx` (Class pills + Arena/Spotlight dropdowns), allowed `topicSlug` on `NON_ACADEMIC` in `questionForm.js`, added `classLevels` multi-select & badges to `BlueprintEditorSheet.jsx` / `AdminExamsBlueprintsPage.jsx`, and extended `codeImportSpec.js` for optional `class`/`classLevels` & `arena`/`spotlight` fields.

### F4 — Lightweight EN/BN i18n
- Added `client/src/i18n/{en,bn,useT}.js` with `{n}` interpolation and `document.documentElement.lang` synchronization.

### F5 — Client Tests & Build Verification
- Added `personas.test.js`, `onboarding-gate.test.jsx`, `fun-arena-picker.test.jsx`, `preference-defaults.test.jsx`, and extended `phase7-a11y-contrast.test.jsx` to audit persona light/dark accent tokens (≥ 4.5:1 WCAG AA).
- **Verified**: 25/26 client test files (84/85 tests) passing; Vite production build succeeds cleanly (`dist/` built in ~1.4s).
  - *Note*: The single failing test (`phase4-student-experience.test.jsx:130`, expecting raw slug `/rotational-motion/i` on `DashboardPage`) is a pre-existing baseline failure from `prettifySlug` formatting weak topic slugs as `"Rotational Motion"`. It was intentionally not weakened.
