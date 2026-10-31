# Firebell frontend

The web app for Firebell, an incident-response and on-call platform. It runs fully against mocks, and switches to the real API with one setting.

## Quick start

Needs Node 22.12 or newer. Yarn 4 is committed in `.yarn/releases`, so any global `yarn` runs the right version.

```bash
yarn install
```

```bash
yarn dev:mock
```

Open http://localhost:5173 and log in with a demo account.

## Demo logins (mock mode)

The password for all of them is `firebell-demo`.

| Email | Role in Acme | Notes |
|---|---|---|
| `priya@acme.dev` | responder | On call now. Also an admin of Globex, so she has the org switcher. |
| `arjun@acme.dev` | admin | Asks for a TOTP code: `123456`. |
| `meera@acme.dev` | owner | The only owner of Acme. |
| `rohan@acme.dev` | responder | |
| `kavya@acme.dev` | viewer | Shows the view-only states. |

Other demo links: `/status/acme` is the public status page, `/invite/demo-invite` is a pending invitation for someone else, and `/invite/demo-invite-meera` is one Meera can accept.

Demo state is stored in `localStorage`, so it survives reloads and is shared between tabs. It stays seeded with `faker.seed(42)` until you change it.

## Simulator

In mock mode, a **Simulator** button sits at the bottom left of the content area. It stands in for your alert sources and for other people:

- Fire SEV1 alert on a service
- Fire duplicate alert (grouped, no new pages)
- Advance escalation to next level, up to "Escalation exhausted"
- Another user acknowledges
- Resolve from source
- Drop / restore connection (shows the "Live updates paused" banner, and refetches on restore)
- Reset demo data

Triggered incidents also escalate on their own when the countdown reaches zero. The Simulator and everything else in `src/mocks` is left out of real builds.

## Scripts

| Command | What it does |
|---|---|
| `yarn dev` | App against the real backend. Vite proxies `/v1` and `/socket.io` to `http://localhost:3000`. |
| `yarn dev:mock` | App with MSW mocks, mock real-time and the Simulator. |
| `yarn build` | Typecheck, then a production build in `dist/`. |
| `yarn build:mock` | Production build that keeps the mocks, for hosting a demo. |
| `yarn lint` | ESLint, with warnings as failures. |
| `yarn typecheck` | TypeScript, strict. |
| `yarn test` | Vitest unit tests. |
| `yarn e2e` | Playwright against `dev:mock` on port 5174, including axe. Needs `yarn playwright install chromium` once. Saves screenshots to `e2e/__screenshots__/`. |

## Architecture

```
src/
  app/          router (lazy routes), guards, session wiring, app shell, error boundaries
  api/          fetch client, problem+json, Zod schemas, query keys, hooks per resource
  realtime/     RealtimeClient interface, Socket.IO client, cache patchers
  features/     one folder per product area
  components/   shared components, and ui/ for restyled Radix primitives
  lib/          time zones, formatting, shortcuts, theme
  mocks/        MSW handlers, in-memory database, incident and schedule engines, Simulator
  styles/       design tokens and globals
e2e/            Playwright specs
docs/           design system, screens, API contract, progress log, contract drift
```

How the main pieces fit together:

- **Server access** goes only through `src/api`. Components use hooks such as `useIncidents`, and ESLint forbids `fetch` in features. Query keys start with `['org', orgId, …]`, so switching orgs can't show another tenant's data.
- **Auth:** the access token stays in memory. A refresh cookie restores the session on reload. Concurrent 401s share one refresh, and each request retries once. Logging out in one tab logs out the others.
- **Contract checks:** every response goes through `parseResponse()` with a Zod schema. A mismatch throws in tests and warns in dev.
- **Real-time** goes through the `RealtimeClient` interface. Events patch the TanStack Query cache in `realtime/cachePatchers.ts`, and a reconnect refetches, because events aren't replayed.
- **Mode switch:** `VITE_API_MOCKS=true` starts MSW and swaps in the mock real-time client before first render. Vite inlines the flag, so real builds drop that code.

## Further reading

- [docs/switch-to-real-api.md](docs/switch-to-real-api.md): how to point this at your backend
- [docs/contract-drift.md](docs/contract-drift.md): everything the UI needs that the API contract doesn't define
- [docs/ui-progress.md](docs/ui-progress.md): decisions, deviations and known gaps
- [docs/design-system.md](docs/design-system.md), [docs/screens.md](docs/screens.md), [docs/api-contract.md](docs/api-contract.md): the specs
