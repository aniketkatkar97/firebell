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
| 18 | Invitations | Resend = `DELETE …/invitations/:id`, then `POST …/invitations` with the same email and role | The screen wants "resend". The contract has no resend, so a failure between the two calls leaves the invitation cancelled, and the UI says so. |
| 19 | Slack connect | `GET …/slack/install` works as a top-level same-tab navigation | The contract marks it `admin+`, but a navigation can't send the in-memory bearer token. The backend needs another way to authenticate it, such as the refresh cookie or a short-lived signed URL. |
| 20 | Webhook events | `incident.created`, `.acknowledged`, `.resolved`, `.reopened`, `.escalated`, `.severity_changed`, `status_update.posted`, `postmortem.published` | The create dialog lists events with descriptions. The contract only types `events` as `string[]`. |
| 21 | Audit log | Action slugs are `<resource>.<verb>`, and `?action=` matches exactly or by `<resource>` prefix. Also `invitation.cancelled`, `team.created/updated/deleted`, `slack.disconnected`. | The action filter and the human sentences need a known list. The contract has only `action: string`. Unknown actions fall back to a generic sentence. |
| 22 | Notification rules | "Reset to defaults" uses a default rule set held in the client, saved with `PUT` | The contract has no defaults endpoint. |
| 23 | Webhook settings | `PATCH …/webhooks/:id` accepts `status: "active" \| "disabled"`, and re-enabling resets `consecutiveFailures` | Needed to re-enable an auto-disabled endpoint. The contract doesn't list the PATCH fields. |
| 24 | Analytics team filter | `teamId` is also sent to `…/analytics/services`, `/volume` and `/noisy-services` | The page's team filter scopes every chart. The contract only lists `teamId` on `/summary`. |
| 25 | Postmortem images | Markdown stores the URL from `GET …/uploads/:uploadId/url` | The contract calls that URL short-lived, so an image in a saved postmortem would stop loading when it expires. The backend needs a stable attachment URL, or Markdown must store the upload ID and the UI must resolve it at render time. |
| 26 | Integration snippets | Ingest at `ingestUrl` signed with `X-Firebell-Signature: sha256=<hex HMAC-SHA256 of the raw body>`, JSON body `{summary, severity, fingerprint, status}`. Alertmanager sends the secret as a Bearer credential, since it can't compute an HMAC. | The contract says nothing about how ingest requests authenticate or what they carry, and the snippets have to be ready to paste. |
| 27 | New schedule | `POST …/schedules` accepts `layers: []` | The create dialog asks for name and zone only, and layers are added in the editor afterwards. The contract doesn't state a minimum. |
