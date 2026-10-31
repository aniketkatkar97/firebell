# Firebell frontend: working rules

Firebell is an incident-response and on-call platform (think a focused PagerDuty). This folder, `frontend/`, is the React web app. The backend lives in `../backend/` and is being built separately by a human; **never modify anything outside `frontend/`**. You may read `../backend/openapi.json` if it exists.

## Read before working
- `docs/design-system.md`: tokens, type, components, motion, accessibility. Mandatory.
- `docs/design-reference.html`: visual reference for the incident list, incident detail and public status page. Match it.
- `docs/screens.md`: what every screen does and when it's done.
- `docs/api-contract.md`: endpoints, types, auth flow, real-time events.
- `docs/ui-progress.md`: your own progress log. Update it at the end of every phase.

## Stack (use latest stable versions; don't add others without a stated reason in ui-progress.md)
React 19 + TypeScript (strict) · Vite · Yarn 4 (`nodeLinker: node-modules`) · React Router (data router, lazy routes) · TanStack Query · TanStack Table · Tailwind CSS v4 · shadcn/ui (Radix), restyled to our tokens · lucide-react · Zod · react-hook-form + @hookform/resolvers · socket.io-client · Luxon (time zones) · Recharts · dnd-kit · cmdk (via shadcn Command) · sonner · react-markdown + remark-gfm (sanitized) · MSW (mocks) · @faker-js/faker (mock data) · Vitest + Testing Library · Playwright + @axe-core/playwright · Orval (later, when `openapi.json` exists).

## Commands
- `yarn dev`: app against the real backend (Vite proxy `/v1` and `/socket.io` → `http://localhost:3000`)
- `yarn dev:mock`: app with MSW mocks + mock real-time + Simulator panel (`VITE_API_MOCKS=true`)
- `yarn lint` · `yarn typecheck` · `yarn test` · `yarn e2e` (Playwright, runs against `dev:mock`) · `yarn build`
- `yarn gen:api`: Orval from `../backend/openapi.json` (add when the file exists)

## Structure
```
src/
  app/          router.tsx, providers.tsx, AppShell/, ErrorBoundary, routes (lazy)
  api/          client.ts (fetch + auth refresh), problem.ts, types.ts, schemas.ts (Zod), keys.ts, hooks/<resource>.ts
  realtime/     RealtimeClient interface, socketClient.ts, mockClient.ts, useIncidentRoom.ts, cachePatchers.ts
  features/     auth/ incidents/ oncall/ services/ escalation/ schedules/ postmortems/ analytics/ status-pages/ public-status/ members/ webhooks/ audit/ settings/ profile/
  components/   ui/ (shadcn, restyled) + shared: SeverityBadge, StatusPill, RelativeTime, Avatar, Timeline, EmptyState, ProblemPanel, Kbd, PageHeader, FilterChips, CopyField, OneTimeSecret
  lib/          time.ts (Luxon), format.ts (durations), shortcuts.ts, theme.ts, cn.ts
  mocks/        browser.ts, db.ts (in-memory, seeded), handlers/<resource>.ts, simulator/
  styles/       tokens.css (CSS variables from design-system.md), globals.css
e2e/            Playwright specs
```

## Rules
1. **All server access goes through `src/api`.** Components never call `fetch` directly. Hooks are named `useIncidents`, `useAcknowledgeIncident`, etc. Query keys start with `['org', orgId, …]` so switching orgs can never show another tenant's data.
2. **Auth:** access token in memory only (never localStorage/sessionStorage); refresh via cookie with a single in-flight refresh promise; retry once on 401. See the contract's auth flow.
3. **Zod everywhere at the edges:** every form uses a Zod schema with `zodResolver`; API responses are parsed with the matching schema via `parseResponse()`, which throws in tests and `console.warn`s in dev (contract drift detector). Keep schemas in `src/api/schemas.ts` until Orval generates them.
4. **Real-time** goes through the `RealtimeClient` interface; events patch the TanStack Query cache in `cachePatchers.ts`. Never put socket logic in components.
5. **Styling** only via tokens (Tailwind theme mapped to CSS variables). No raw hex values in components, no default shadcn/zinc styling, no `rounded-lg` on everything. Severity and status always use `<SeverityBadge>` / `<StatusPill>`.
6. **Times** shown in the viewer's zone with abbreviation; schedule screens also show the schedule's zone. Use helpers in `lib/time.ts`; never `Date` arithmetic for days.
7. **Accessibility** (WCAG 2.2 AA) and **responsiveness** (375 px up) are part of done, not polish.
8. **Every data screen** has loading (skeleton), empty, error (ProblemPanel with requestId) and no-permission states.
9. **URLs hold state** for filters, tabs and ranges.
10. **Mocks mirror the contract exactly**, including problem+json errors, 409s, rate limits and pagination. The Simulator is only bundled in mock mode.
11. Keep components small; co-locate feature code; prefer composition over prop explosions. No `any`. No disabled lint rules without a comment explaining why.
12. If the contract seems wrong or incomplete for a screen, don't invent silently: implement the most reasonable shape, mark it in `docs/contract-drift.md`, and keep going.

## Definition of done (per phase)
`yarn lint`, `yarn typecheck`, `yarn test`, `yarn e2e` pass · screens match `screens.md` "Done when" · checked at 1400 px and 390 px in light and dark (Playwright screenshots in `e2e/__screenshots__/`) · axe shows no serious/critical violations · `docs/ui-progress.md` updated · committed as `ui: <phase summary>`.
