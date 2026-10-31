# Firebell UI progress

Resume from the first phase not marked done.

| Phase | Status |
|---|---|
| 1. Foundation | done |
| 2. API layer, mocks, auth | done |
| 3. Incidents | done |
| 4. On-call configuration | not started |
| 5. Communication & learning | not started |
| 6. Organization & profile | not started |
| 7. Hardening & handover | not started |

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

## Known gaps

- **Hovered row contrast.** Status text on a hovered row (`--surface-2`) is about 4.1:1 for Resolved and 4.4:1 for Acknowledged, just under AA. It only happens while hovering, and both colours come straight from the design system. Worth darkening those two tokens slightly if you want a strict pass.
