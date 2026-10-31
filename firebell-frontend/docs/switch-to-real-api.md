# Switching to the real API

The folder names in the repo are `firebell-frontend/` and `firebell-backend/`, so the paths below use those.

## 1. Point the app at your backend

Mocks are off unless you ask for them. `yarn dev` runs in real mode, with `VITE_API_MOCKS` unset.

If you've set the flag in a local env file, turn it off in `.env.local`:

```
VITE_API_MOCKS=false
```

Start your backend on port 3000, then run:

```bash
yarn dev
```

Vite proxies `/v1` and `/socket.io` to `http://localhost:3000`. To use another port, set `VITE_API_PROXY_TARGET` in `.env.local`.

For production, build with `VITE_API_URL` set to the gateway origin. The app then calls that origin directly, so your backend must allow it through CORS with credentials, and the refresh cookie must work across those origins.

Web push also needs `VITE_VAPID_PUBLIC_KEY`.

## 2. What your backend has to do beyond the endpoints

- **Refresh cookie:** `POST /v1/auth/login` and `POST /v1/auth/refresh` set an httpOnly cookie with path `/v1/auth`. Every request is sent with `credentials: 'include'`.
- **Errors:** return `application/problem+json` with a stable `type`. The UI branches on `type`: for example `totp-required`, `invalid-credentials`, `invalid-transition`, `slug-taken`, `last-owner`, `role-above-own`, `has-open-incidents`, `in-use`, `email-mismatch`, `url-not-allowed`.
- **Rate limits:** send `Retry-After` on 429. The login screen turns it into "try again in N minutes".
- **Socket.IO:** read `auth.token` in the handshake. The client reconnects with a new token after each refresh.
- **Headers across origins:** in production, expose `X-Total-Counts` and `Retry-After` through `Access-Control-Expose-Headers`, or the browser hides them from the client.

## 3. Resolve the contract drift first

[contract-drift.md](contract-drift.md) lists what the UI needs that the contract doesn't define, and the mocks implement all of it. Decide each row: build it, or tell me to change the UI. The ones that will visibly break if they're missing:

- `GET /v1/invitations/:token`: the invite page can't load without it.
- `GET …/timeline?order=desc`: without it, the timeline shows the oldest events first.
- `assigneeId=me` and `assigneeId=unassigned`: the Assignee filter.
- `GET …/webhooks/:id`: the webhook detail page.
- Slack install authentication: a top-level navigation can't send the bearer token.
- Postmortem image URLs: saved Markdown would hold a short-lived URL that expires.
- The timeline event `data` shapes: the sentences in the timeline read these field names.

## 4. Read the contract drift warnings

Every response is checked against its Zod schema by `parseResponse()` in `src/api/client.ts`. Keep the browser console open in `yarn dev`. A mismatch looks like this:

```
[contract drift] GET /v1/orgs/…/incidents: data.0.escalation.nextAt: Invalid input: expected string, received undefined
```

That reads as: which request, then the path to the field, then what was wrong. Up to five issues are listed per response, and the raw body is logged next to the message.

| Build | What happens on a mismatch |
|---|---|
| Tests (`MODE=test`) | Throws, so the test fails |
| `yarn dev` | `console.warn`, and the app carries on with the data as it arrived |
| Production | Nothing is logged, and the app carries on with the data as it arrived |

Extra fields don't warn: they're stripped, so adding a field to the API is always safe. Only missing or wrongly typed fields do.

When you get a warning, either the backend is wrong and you fix it there, or the contract changed and you update `src/api/schemas.ts`. Add a row to `contract-drift.md` if it's a real disagreement.

## 5. Generate types with Orval

Do this once `../firebell-backend/openapi.json` exists. Until then, `src/api/schemas.ts` is the source of truth.

```bash
yarn add -D orval
```

Add `orval.config.ts` next to `package.json`:

```ts
import { defineConfig } from 'orval';

export default defineConfig({
  types: {
    input: '../firebell-backend/openapi.json',
    output: { target: 'src/api/generated/types.ts', mode: 'single', client: 'fetch' },
  },
  zod: {
    input: '../firebell-backend/openapi.json',
    output: { target: 'src/api/generated/schemas.ts', mode: 'single', client: 'zod' },
  },
});
```

Add the script to `package.json`:

```json
"gen:api": "orval --config orval.config.ts"
```

Then run it:

```bash
yarn gen:api
```

`src/api/generated/` is already excluded from ESLint and Prettier.

**Keep the hook surface unchanged.** Generate only types and Zod schemas, not a client or React Query hooks. Components keep importing from `@/api/hooks`, and nothing outside `src/api` should import from `generated/`.

Move over one piece at a time:

1. In `src/api/schemas.ts`, re-export the generated schema in place of a handwritten one, keeping the same export name. For example, `export { incidentResponse as incidentSchema } from './generated/schemas';`.
2. `src/api/types.ts` infers from those schemas, so the types follow without edits.
3. Run `yarn typecheck`. Each error is a place where the real API differs from what the UI assumed. Fix it in the UI, or list it in `contract-drift.md`.

The contract's source-of-truth order is `openapi.json`, then `docs/api-contract.md`. If they disagree, follow `openapi.json` and add a row to the drift file.

## 6. Keep the mocks honest

Keep using `yarn dev:mock` and `yarn e2e`. The e2e suite always runs against mocks, so it's fast and needs no backend. When the contract changes, update the handlers in `src/mocks/handlers/` too, or the mocks and the real API will drift apart. `src/mocks/seed.test.ts` checks the seed data against the schemas, which catches most of this.

To exercise the real API end to end, run the app with `yarn dev` and walk the screens by hand with the console open, or point a copy of the specs at it. Specs that use the Simulator can't run against a real backend.
