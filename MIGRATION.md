# Migration Notes — Phase 0

none (test tooling devDependencies and test harness only; no runtime or database changes).

## Dev Dependencies Added
- `server`: `mongodb-memory-server` (for real MongoDB integration tests)
- `client`: `@testing-library/react`, `@testing-library/user-event`, `jsdom` (v26, compatible with Node 20 & 22)

Run `pnpm install` after applying the zip to install the new test devDependencies.
