# Firebell UI progress

Resume from the first phase not marked done.

| Phase | Status |
|---|---|
| 1. Foundation | done |
| 2. API layer, mocks, auth | done |
| 3. Incidents | done |
| 4. On-call configuration | done |
| 5. Communication & learning | done |
| 6. Organization & profile | done |
| 7. Hardening & handover | done |

## Decisions and deviations

- **Folder names.** The docs say `frontend/` and `../backend/`. The repo uses `firebell-frontend/` and `firebell-backend/`, so `gen:api` reads `../firebell-backend/openapi.json`.
- **TypeScript 6.0, not 7.** TypeScript 7 is the latest, but `typescript-eslint` requires `<6.1`. Pinned `~6.0` so linting works.
- **Yarn through `yarnPath`.** The machine's global Yarn is 1.22. The repo commits `.yarn/releases/yarn-4.18.1.cjs`, so plain `yarn` runs Yarn 4 without enabling corepack.
- **Extra dependencies beyond the CLAUDE.md stack:**
  - `clsx`, `tailwind-merge`, `class-variance-authority`: the standard shadcn/ui class utilities.
  - `rehype-sanitize`: the "sanitized" part of react-markdown.
  - `react-is`: required peer of Recharts.
  - `@testing-library/dom`: required peer of Testing Library.
- **shadcn/ui components are written by hand** on Radix (`radix-ui`) and live in `src/components/ui/`, so nothing keeps the default shadcn look.
- **Design reference vs design system.** Where they disagree, the design system wins, as it says. Examples: buttons are 32 px tall (the reference renders 37 px); Partial outage is SEV2 orange (the reference uses amber); the mobile incident toolbar is a sticky bottom bar (from `screens.md`).
- **Person colours** are tokens (`--person-1…8`), shared by avatars and schedule shifts. All pass 4.5:1 with white text. The reference only showed four.
- **Viewer time zone** is the profile's time zone when set, otherwise the browser's.
- **Dev server for e2e** runs on port 5174, so `yarn e2e` doesn't clash with a running `yarn dev` on 5173.

- **Mock state lives in `localStorage`** (`firebell-mock-db-v1`), with a `BroadcastChannel` for events. Demo state survives reloads and a second tab updates live, like a socket. The real client still keeps its token in memory only. "Reset demo data" in the Simulator reseeds.
- **Mock refresh cookie is not httpOnly**, because MSW can only write `document.cookie`. It holds a user ID and exists only in mock mode.
- **Simulator sits at the bottom-left of the content area,** not the window, because the window corner is the account menu.
- **Priya is also an admin of Globex,** so the org switcher works for the main demo login.
- **Schemas use plain `z.object`**, not `looseObject`: unknown fields are stripped rather than kept, because loose objects give every inferred type an index signature that breaks spreads and `Omit`.

- **Kavya Shah is a viewer** in the mock, so view-only states can be seen by logging in as `kavya@acme.dev`.
- **The mobile toolbar** is the sticky bottom bar from `screens.md`, not the wrapped toolbar in the reference.
- **Escalation hint is under the status pill**, as `screens.md` says. The reference shows it under the assignee.

### Phase 4
- **Timeline axis is elapsed time.** Every hour has the same width, so 23 h and 25 h days really are narrower or wider. Geometry is pure and unit-tested in `features/schedules/timelineGeometry.ts`.
- **Preview sentence delays are per level, not cumulative,** matching the example in `screens.md`.
- **A new policy is the full editor at `/escalation-policies/new`,** because the API needs at least one level with a target.
- **Non-admins don't get the Integrations tab,** because `GET` on integrations is admin+. A direct `?tab=integrations` shows the no-permission panel.
- **Added:** "Nobody on call" gaps on the Final row, a detail strip for exact times on touch, test-alert per integration, and Danger zone delete for schedules and policies.

### Phase 5
- **The postmortem Timeline section is a list of rows,** because the contract type is `{at, text}[]`. Import skips delivery noise and is idempotent.
- **MTTA and MTTR are two charts,** because MTTR is many times MTTA and a shared axis would flatten it.
- **The volume chart goes daily at 14 days or fewer.**
- **Solid banners** for Degraded, Partial and Maintenance use the `-fg` tokens as fill, because the `-bg` tokens are pale.
- **Uptime bars are one tab stop per component,** moved with arrow keys, not 90 tab stops.
- **Added:** Move up and Move down next to drag handles (WCAG 2.5.7), Insert on existing attachments, and sortable tables.

### Phase 6
- **Deletion progress also shows on the blocking "being deleted" page,** because the org status can flip on any refetch and unmount the dialog. A reload mid-saga still reaches the end.
- **Resend invitation** is cancel then re-create, because the contract has no resend.
- **The last owner's role select stays enabled,** so the server's `last-owner` error is what the user sees. Remove is disabled for the last owner and for yourself.
- **Mock mode fakes the push subscription,** because the mock has no push service and the MSW worker already controls `/`.
- **Chromium lists `Asia/Calcutta`, not `Asia/Kolkata`,** so `timeZoneOptions(current)` adds the current value when it's missing.

### Phase 7
- **Bundle:** every route is its own lazy chunk, and so is the shell. First load is about 243 KB of JS gzipped (`index` 159, `hooks` 84), mostly react-dom, luxon, react-router and zod. Recharts (107 KB gzipped) only loads on Analytics, and the Markdown stack (51 KB) only on screens that render Markdown. A real build contains no faker, MSW, Simulator or demo credentials, and no `mockServiceWorker.js`.
- **`e2e/phase7-sweep.spec.ts`** runs axe on every route in both themes, checks for page overflow at 375/768/1024/1400, forces 500s on every data screen, walks a brand-new org for empty states, and checks reduced motion. It forces errors through a mock-only `firebell-mock-fail` key in `localStorage`.

## Known gaps

- **Hovered row contrast.** Status text on a hovered row (`--surface-2`) is about 4.1:1 for Resolved and 4.4:1 for Acknowledged, just under AA. It only happens while hovering, and both colours come straight from the design system. Worth darkening those two tokens slightly if you want a strict pass.
- **Severity chart colours.** SEV2 and SEV3 fail a colour-blind distance check (deutan ΔE 0.9 in light mode). Compensated with fixed stack order, gaps, legend, tooltip and a table view. The tokens are worth revisiting.
- **Postmortem images on a real backend.** Markdown stores the short-lived URL from `…/uploads/:id/url`, so saved images would stop loading. Needs a backend decision (drift row 25).
- **Mock uploads live in memory,** so mock images 404 after a reload.
- **Real push is untested end to end,** including VAPID subscribe and the `public/sw.js` handlers.
- **Status page editor** has no unsaved-changes warning on navigation, only a label.
- **Webhook detail on phones** stacks settings above the delivery log, so the log sits below a long form.
- **Not covered by e2e:** drag reorder by pointer (keyboard and Move buttons are), real OS file drop, the delete-schedule and delete-policy 409 flows, and forced error states on phase 4 screens.
- **Socket.IO in the first-load bundle.** Public status pages load it without using it. Loading it lazily would save about 12 KB gzipped.
- **`CLAUDE.md` and `docs/api-contract.md` still say `frontend/` and `../backend/`.** I left your spec files as they were.
