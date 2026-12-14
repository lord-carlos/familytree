# Product Polish Todo

Findings from reviewing the app, grouped by status.

## Fixed & verified

Verified with `bun run build` plus Playwright screenshots/checks on desktop (1280×800) and mobile (390×844): main view, edit mode, person info panel, edit form, login screen, logout button, German header, and load-error/retry flow.

- [x] **Mobile header overlap** — the centered title collided with the "Done editing" button on narrow screens. Replaced with a left-aligned brand + title and right-aligned actions that truncate cleanly.
- [x] **Inconsistent header styling** — mismatched blue/green buttons, bare text buttons, and hardcoded "Toggle orientation" title. Unified into the warm green/earth palette with consistent 36px controls and translations.
- [x] **No logout control** — password-protected instances had no way to log out. Added `X-Auth-Enabled` header from `/api/auth/check`, `authEnabled` state, and a logout button that also closes the SSE connection.
- [x] **Edit-mode chart glitch** — toggling edit mode re-created the chart with a 1s transition, piling all cards in the center and losing context. Rebuilds now skip the transition; mobile uses a readable initial zoom centered on the main person instead of fitting the whole tree tiny.
- [x] **Unstyled person panel** — the family-chart info/edit panel looked like raw library output: giant 400px avatar, plain labels, oversized default buttons. Restyled into a proper detail panel with avatar preview, uppercase field labels, segmented gender control, styled date inputs, and clear primary/secondary/danger actions.
- [x] **Mobile form sheet positioning** — family-chart sets inline `position: relative` on the form container, breaking the bottom-sheet layout. Mobile overrides now use `!important` and auto-height up to 55dvh.
- [x] **Empty info panel leftovers** — non-editable forms still rendered an `<hr>` and a stray border under the avatar field. Hidden/cleaned up.
- [x] **No loading state** — initial app boot showed plain "Loading...", and the tree fetch had no indicator. Added branded loading screen and chart loading overlay with spinner.
- [x] **No error state or retry** — tree fetch failures were unhandled and left a blank screen. Added error overlay with retry button.
- [x] **Silent save/lock failures** — `saveTree`, lock acquire/release, and SSE updates ignored failures. Added response checks, error toasts, and busy-state guards on header buttons.
- [x] **SSE reconnect bug** — after a closed `EventSource`, `es` was never cleared, so reconnect attempts were no-ops. Fixed and reset client ID on disconnect.
- [x] **Avatar placeholder was literally `??`** — replaced with a person SVG on a themed background, converted preview to a real button, added an always-visible camera badge for touch devices, and replaced `alert()` with an error toast.
- [x] **Cropper styling** — aligned black/blue cropper chrome with the app palette and added safe-area padding.
- [x] **Toast overflow on mobile** — long messages used `white-space: nowrap` and could overflow the viewport. Wrapped, constrained width, and added info/success/error variants.
- [x] **Corrupted translations** — `de.json` and `da.json` contained replacement characters (`�`). Rewrote both files with proper UTF-8 text and added keys for new UI strings.
- [x] **Generic favicon** — replaced the Vite-style purple favicon with a custom family-tree mark matching the brand.
- [x] **Login screen polish** — added brand mark, consistent card styling, error state on input, and translated network errors.
- [x] **Language switcher accessibility** — dropdown options are now real buttons with `aria-expanded` / `aria-selected`.

## Known remaining issues / next ideas

- [ ] **Delete orphaned images** — uploaded avatar files and `images` rows remain after deleting a person. Needs cleanup that still supports undo/revert flows.
- [ ] **Tree name editing** — tree name exists in the DB (`family_tree.name`) but is not exposed or editable in the UI.
- [ ] **Export tree** — no JSON or image export yet.
- [ ] **Empty-tree placeholder** — a brand-new tree still uses a fake editable person card ("Click to edit") instead of a proper empty-state / onboarding card.
- [ ] **Saving feedback** — saves are silent on success; consider a subtle "Saving… / Saved" indicator and/or debouncing rapid edits.
- [ ] **Delete confirmation** — deleting a person or relation happens immediately; consider a confirmation dialog or undo affordance in the UI.
- [ ] **Lock heartbeat** — the server refreshes the edit lock only on tree saves; a long editing session without changes can expire after 15 minutes.
- [ ] **Image / asset cleanup** — `client/public/icons.svg` appears to be an unused template leftover; verify before removing.
- [ ] **Auth session persistence** — sessions live in memory only, so a server restart logs everyone out (may be acceptable, document it).
- [ ] **Offline indicator** — when SSE is disconnected, Edit is disabled silently; consider a small connection-status indicator/tooltip.
