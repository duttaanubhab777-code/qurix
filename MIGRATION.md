# Phase 3 Migration Notes — Design System, Theming & Motion Foundations

## Database & Environment Variables
- **No database migrations required.**
- **No new environment variables required.**
- **No new npm/pnpm dependencies added** (no `pnpm install` needed if Phase 2 packages are already installed).

## Client-Side Storage Keys Added
- `localStorage['qurix-theme']`: Stores user theme preference (`"system"` | `"light"` | `"dark"`). Read synchronously in `client/index.html` before first paint to prevent light/dark flash.
- `localStorage['qurix-motion']`: Optional override for motion mode (`"full"` | `"lite"` | `"off"`). Automatically falls back to hardware/reduced-motion detection when unset.

## Backwards Compatibility
- All existing API routes, response envelopes, and page URLs are unchanged.
- Existing `Modal`, `Toast`, `Button`, `PopupSelect`, and `PasswordInput` imports remain backwards-compatible while adopting semantic design tokens and accessibility improvements.
- New UI primitives are exported from `client/src/components/ui/index.js` for use in Phase 4 (Student pages) and Phase 5 (Admin/Teacher console).
