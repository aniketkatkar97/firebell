# Contract drift

Places where the UI needs something `docs/api-contract.md` doesn't define. The mocks implement each of these. Decide on the backend side, then update the contract or tell me to change the UI.

| # | Screen | What the UI assumes | Why |
|---|---|---|---|
| 1 | `/invite/:token` | `GET /v1/invitations/:token` (public) → `{orgName, role, email}` | The screen must show the org name, role and invited email before login. The contract only has `accept`. |
| 2 | `/orgs/new` | `GET /v1/orgs/slug-available?slug=` → `{available}` | "Live availability on blur". The contract only has the 409 `slug-taken` on create. |
| 3 | Status page editor | `GET …/status-pages/slug-available?slug=` → `{available}` | Same "availability check", for status page slugs. |
| 4 | Services list | `Service.lastAlertAt: ISO \| null` | The list shows "last alert time", and the type has no such field. Optional in the Zod schema. |
| 5 | Incident timeline | `GET …/timeline?order=desc` | The contract pages oldest first, but the UI shows newest first and loads older events on demand. Oldest-first paging would need every page before showing the newest event. |
| 6 | Incident filters | `assigneeId=me` and `assigneeId=unassigned` | The Assignee filter includes "Me" and "Unassigned". The contract has only `assigneeId`. |
| 7 | Webhook detail | `GET …/webhooks/:id` | The contract lists `PATCH / DELETE` for `:id`, but no `GET`. The detail page is directly linkable. |
| 8 | Login | `recoveryCode` in `POST /v1/auth/login` | "Use a recovery code" on the TOTP step. The contract body has only `totp`. |
| 9 | Timeline event data | `notification.sent`: `{userId, userName, target, channel, status}`. `incident.escalated`: `{level, reason, target}`. `alert.grouped`: `{fingerprint, summary}`. `incident.triggered`: `{source, severity, summary}`. `incident.severity_changed`: `{from, to}`. `incident.assigned`: `{userId, userName}`. `responder.added`: `{userId, userName, message}`. `incident.resolved`: `{resolution}`. `postmortem.created`: `{postmortemId}`. | `data` is `Record<string, unknown>` in the contract, but the sentences in the design reference need these names. |
| 10 | Status pages list and editor | `PATCH` `componentOverrides: {name, status, until}[]` | The contract says "may include `componentOverrides`" with no shape. |
| 11 | List endpoints | Services, policies, schedules, status pages, webhooks and postmortems all return `{data, nextCursor}` | The contract's general pagination rule, though those rows don't spell it out. Members, invitations, teams, deliveries, integrations and contact methods are plain arrays, as written. |
| 12 | Create/update bodies | `Service` writes use `teamId` and `escalationPolicyId`. Action items use `ownerId`. | The contract says "`Service` fields", but the read type nests `team` and `escalationPolicy`. |
| 13 | `X-Total-Counts` | Also includes `resolved=N` | The Resolved tab has a count. The contract's example only shows triggered and acknowledged. Counts ignore the `status` filter but apply all other filters. |
| 14 | Postmortem conflict | `412 version-conflict` when `If-Match` (the last `updatedAt`) is stale | The editor needs "conflict → reload prompt". The contract defines `If-Match` only for incidents. |
| 15 | Webhook status | Disabled reason is derived from `consecutiveFailures` | The screen wants "Disabled with reason", and the type has no reason field. |
| 16 | Postmortem overdue badge | Counted from `GET …/postmortems?overdue=true&limit=100` | No count endpoint exists, so badges above 100 undercount. |
| 17 | Shell avatar | `Me.avatarColor` (optional) | `UserRef` has `avatarColor` and `Me` doesn't, so your own avatar could differ in colour from your avatar in lists. |
