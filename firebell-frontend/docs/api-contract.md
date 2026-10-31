# Firebell API contract (frontend view)

This is the contract the frontend codes against. It mirrors the product spec. The backend is being built in parallel, so:

- **Source of truth order:** `../backend/openapi.json` (when it exists) → this file.
- Until the real API is ready, the frontend runs against **MSW mocks** that implement exactly this contract (see `src/mocks/`).
- If you find a mismatch between this file and `openapi.json`, follow `openapi.json` and list the difference in `docs/contract-drift.md` so the backend author can decide.

## Conventions

- Base path `/v1`. In dev, Vite proxies `/v1` and `/socket.io` to `http://localhost:3000`. In prod, `VITE_API_URL` is the gateway origin.
- Org-scoped resources live under `/v1/orgs/:orgId/…` (written `…/` below).
- JSON only; camelCase; IDs are 24-char hex strings; times are ISO 8601 UTC strings; durations are seconds.
- **Pagination:** `?limit=25&cursor=…` (limit 1–100) → `{ data: T[]; nextCursor: string | null }`. Default order newest first (timelines: oldest first).
- **Errors:** `application/problem+json`:
  ```ts
  type Problem = {
    type: string;        // stable slug: "validation" | "not-found" | "invalid-transition" | "rate-limited" | "invalid-credentials" | "totp-required" | ...
    title: string; status: number; detail?: string; instance?: string; requestId?: string;
    errors?: { path: string[]; message: string }[];   // field errors for 422
  };
  ```
- **Rate limits:** `RateLimit-Limit/Remaining/Reset` headers; 429 carries `Retry-After` (seconds).
- **Optimistic concurrency:** incidents carry `version`; PATCH may send `If-Match: <version>` (412 on mismatch).

## Auth flow (what the client must implement)

1. `POST /v1/auth/login` → `{ accessToken, expiresIn, user }` and an httpOnly refresh cookie (path `/v1/auth`). Keep the access token **in memory only**.
2. On app boot, call `POST /v1/auth/refresh` (cookie) to restore the session silently; if 401, show the login page.
3. Every API call sends `Authorization: Bearer <accessToken>`. On 401, run **one** shared refresh (single in-flight promise), then retry the original request once. If refresh fails, clear the query cache and go to `/login?next=…`.
4. Refresh proactively ~60 s before `expiresIn` elapses.
5. Socket.IO connects with `auth: { token }` and reconnects with the new token after each refresh.
6. `401 totp-required` from login → show the 6-digit code step and resend login with `totp`.

## Shared types

```ts
type ID = string; type ISO = string;
type Role = "viewer" | "responder" | "admin" | "owner";
type Severity = "SEV1" | "SEV2" | "SEV3" | "SEV4";
type IncidentStatus = "triggered" | "acknowledged" | "resolved";
type Channel = "push" | "slack" | "email";
type UserRef = { id: ID; name: string; email?: string; avatarColor?: string };

type Me = { id: ID; email: string; name: string; timeZone: string; emailVerified: boolean; twoFactor: boolean;
  memberships: { orgId: ID; orgName: string; orgSlug: string; role: Role }[] };

type Org = { id: ID; name: string; slug: string; timeZone: string; status: "active" | "deleting";
  settings: { weeklyReport: boolean } };
type Member = { user: UserRef; role: Role; joinedAt: ISO };
type Invitation = { id: ID; email: string; role: Role; invitedBy: UserRef; expiresAt: ISO };
type Team = { id: ID; name: string; members: UserRef[] };

type Service = { id: ID; name: string; description?: string; team: { id: ID; name: string } | null;
  escalationPolicy: { id: ID; name: string } | null; defaultSeverity: Severity; autoResolve: boolean;
  ackTimeoutMinutes: number | null; groupingLabels: string[]; slackChannelId: string | null;
  openIncidentCount: number; createdAt: ISO };
type Integration = { id: ID; name: string; type: "generic" | "alertmanager" | "github"; keyPrefix: string;
  lastUsedAt: ISO | null; createdAt: ISO;
  ingestUrl?: string; signingSecret?: string };   // only in the create/rotate response

type Alert = { id: ID; serviceId: ID; incidentId: ID | null; status: "firing" | "resolved"; severity: Severity;
  summary: string; details?: string; labels: Record<string, string>; fingerprint: string; source: string;
  occurredAt: ISO; receivedAt: ISO; raw?: unknown };

type IncidentSummary = { id: ID; number: number; title: string; status: IncidentStatus; severity: Severity;
  service: { id: ID; name: string; teamName?: string }; assignee: UserRef | null; alertCount: number;
  createdAt: ISO; ackedAt: ISO | null; resolvedAt: ISO | null;
  escalation: { currentLevel: number; nextAt: ISO | null; exhausted: boolean } };
type Incident = IncidentSummary & { description?: string; responders: UserRef[]; dedupKey: string;
  escalation: IncidentSummary["escalation"] & { policyId: ID; policyName: string;
    levels: { level: number; label: string; pagedAt: ISO | null; targets: string[] }[] };
  statusPages: { id: ID; title: string; componentName: string; componentStatus: ComponentStatus }[];
  postmortemId: ID | null; postmortemRequired: boolean; reopenCount: number; version: number };

type TimelineEvent = { id: ID; at: ISO;
  type: "incident.triggered" | "incident.acknowledged" | "incident.unacknowledged" | "incident.resolved"
      | "incident.reopened" | "incident.escalated" | "escalation.exhausted" | "incident.severity_changed"
      | "incident.assigned" | "alert.grouped" | "notification.sent" | "notification.failed"
      | "responder.added" | "note.added" | "status_update.posted" | "postmortem.created";
  actor: { type: "user"; id: ID; name: string; via?: "web" | "slack" | "api" } | { type: "source"; name: string } | { type: "system" };
  data: Record<string, unknown> };          // e.g. { level: 2 }, { userId, channel, status }, { body } (Markdown), { phase, message }

type EscalationPolicy = { id: ID; name: string; repeat: 0 | 1 | 2 | 3; version: number;
  levels: { delayMinutes: number; targets: { type: "user" | "schedule" | "team"; id: ID; name: string }[] }[];
  services: { id: ID; name: string }[] };

type Schedule = { id: ID; name: string; timeZone: string;
  layers: { name: string; start: ISO; rotation: "daily" | "weekly"; handoffTime: string; participants: UserRef[];
            restrictions?: { days: ("mon"|"tue"|"wed"|"thu"|"fri"|"sat"|"sun")[]; from: string; to: string }[] }[];
  overrides: { id: ID; user: UserRef; start: ISO; end: ISO; createdBy: UserRef }[] };
type OnCall = { user: UserRef | null; source: "override" | "layer" | "none"; layer?: string; shiftStart?: ISO; shiftEnd?: ISO };
type Shift = { user: UserRef; start: ISO; end: ISO; source: "layer" | "override"; layer?: string };

type ContactMethod = { id: ID; type: Channel; label: string; address?: string; verified: boolean };
type NotificationRule = { severity: Severity; steps: { channel: Channel; delayMinutes: number }[] };
type Delivery = { id: ID; user: UserRef; channel: Channel; status: "queued" | "sent" | "failed";
  attempts: { at: ISO; ok: boolean; error?: string }[]; createdAt: ISO };

type ComponentStatus = "operational" | "degraded" | "partial_outage" | "major_outage" | "maintenance";
type StatusPage = { id: ID; slug: string; title: string; subscriberCount: number;
  components: { name: string; serviceIds: ID[]; status: ComponentStatus; override?: { status: ComponentStatus; until: ISO | null } }[] };
type PublicStatus = { title: string; overall: ComponentStatus;
  components: { name: string; status: ComponentStatus }[];
  activeIncidents: { title: string; startedAt: ISO; updates: { phase: "investigating" | "identified" | "monitoring" | "resolved"; message: string; at: ISO }[] }[];
  updatedAt: ISO };
type Uptime = { components: { name: string; days: { date: string; uptimePct: number; worst: ComponentStatus }[] }[] };

type Postmortem = { id: ID; incident: IncidentSummary; status: "draft" | "in_review" | "published"; dueAt: ISO | null;
  author: UserRef; summary: string; impact: string; rootCause: string; timeline: { at: ISO; text: string }[];
  wentWell: string; wentPoorly: string;
  actionItems: { id: ID; text: string; owner: UserRef | null; dueDate: string | null; done: boolean }[];
  attachments: { id: ID; fileName: string; contentType: string; size: number }[]; updatedAt: ISO };

type WebhookEndpoint = { id: ID; url: string; description?: string; events: string[];
  status: "active" | "disabled"; consecutiveFailures: number; createdAt: ISO; signingSecret?: string };
type WebhookDelivery = { id: ID; eventType: string; status: "pending" | "succeeded" | "failed";
  attempts: { at: ISO; responseCode: number | null; durationMs: number; error?: string }[]; nextRetryAt: ISO | null };

type AuditEntry = { id: ID; at: ISO; actor: UserRef; action: string; target: { type: string; id: ID; label?: string };
  diff: { path: string[]; from: unknown; to: unknown }[]; ip: string; requestId: string };

type AnalyticsSummary = { incidents: { total: number } & Record<Severity, number>;
  mttaSeconds: number | null; mttrSeconds: number | null; ackedWithin5mPct: number | null; escalationExhausted: number };
```

## Endpoints

Auth labels: `public`, `user` (logged in), `viewer+`, `responder+`, `admin+`, `owner`.

### Auth & me
| Method | Path | Auth | Body → Response |
|---|---|---|---|
| POST | /v1/auth/signup | public | `{email,password,name}` → 201 `{user}` (always 201, even if email exists) |
| POST | /v1/auth/verify-email | public | `{token}` → 204 |
| POST | /v1/auth/login | public | `{email,password,totp?}` → `{accessToken,expiresIn,user}`; errors `invalid-credentials`, `totp-required`, 429 |
| POST | /v1/auth/refresh | cookie | → `{accessToken,expiresIn}` |
| POST | /v1/auth/logout | user | → 204 |
| POST | /v1/auth/forgot-password | public | `{email}` → 202 always |
| POST | /v1/auth/reset-password | public | `{token,password}` → 204 |
| GET / PATCH | /v1/me | user | `Me` / `{name?,timeZone?}` |
| GET | /v1/me/sessions | user | `{data:{id,device,ip,lastUsedAt,current}[]}` |
| DELETE | /v1/me/sessions/:id | user | 204 |
| POST | /v1/me/2fa/setup · /enable · /disable | user | `{otpauthUrl,qrSvg}` · `{code}`→`{recoveryCodes}` · `{code}` |
| GET / POST | /v1/me/contact-methods | user | `ContactMethod[]` / `{type:"email",address}` |
| POST | /v1/me/push-subscriptions | user | `{endpoint,keys:{p256dh,auth},label}` |
| DELETE | /v1/me/contact-methods/:id | user | 204 |
| POST | /v1/me/contact-methods/:id/test | user | 202 |
| GET / PUT | /v1/me/notification-rules | user | `{rules: NotificationRule[]}` |

### Orgs, members, teams
| Method | Path | Auth | Notes |
|---|---|---|---|
| POST / GET | /v1/orgs | user | create `{name,slug,timeZone}` (409 `slug-taken`) / list mine |
| GET / PATCH | /v1/orgs/:orgId | viewer+ / admin+ | `Org` |
| DELETE | /v1/orgs/:orgId | owner | `{confirmSlug}` → 202 `{deletionId,status}`; progress `GET …/deletion` → `{status:"running"|"done"|"failed", steps:{name,status}[]}` |
| GET | …/members | viewer+ | `Member[]` |
| PATCH / DELETE | …/members/:userId | admin+ | `{role}`; errors `role-above-own`, `last-owner` |
| GET / POST | …/invitations | admin+ | `Invitation[]` / `{email,role}` |
| DELETE | …/invitations/:id | admin+ | |
| POST | /v1/invitations/accept | user | `{token}` → `{orgId,role}`; errors `invalid-token`, `email-mismatch` |
| GET / POST | …/teams | viewer+ / admin+ | `{name,memberIds}` |
| PATCH / DELETE | …/teams/:teamId | admin+ | 409 `in-use` |

### Services & integrations
| Method | Path | Auth | Notes |
|---|---|---|---|
| GET / POST | …/services | viewer+ / admin+ | `Service` fields (see type) |
| GET / PATCH / DELETE | …/services/:id | viewer+ / admin+ / admin+ | delete → 409 `has-open-incidents` |
| GET / POST | …/services/:id/integrations | admin+ | create `{name,type}` → `Integration` **with** `ingestUrl` + `signingSecret` (show once, copy buttons, "I've saved it" confirm) |
| POST | …/integrations/:id/rotate | admin+ | new secret once; old valid 24 h |
| DELETE | …/integrations/:id | admin+ | revoke |
| POST | …/integrations/:id/test-alert | admin+ | sends a sample firing alert through the real pipeline (used by empty states) |
| GET | …/alerts · …/alerts/:id | viewer+ | filters `serviceId,status,incidentId` |

### Incidents
| Method | Path | Auth | Notes |
|---|---|---|---|
| GET | …/incidents | viewer+ | query `status` (csv), `severity` (csv), `serviceId`, `teamId`, `assigneeId`, `q`, `from`, `to`, `limit`, `cursor` → page of `IncidentSummary`. Response header `X-Total-Counts: triggered=1,acknowledged=2` for tab counts |
| POST | …/incidents | responder+ | `{title,serviceId,severity,description?}` → `Incident` |
| GET | …/incidents/:id | viewer+ | `Incident` |
| PATCH | …/incidents/:id | responder+ | `{title?,severity?,assigneeId?}` + `If-Match` |
| POST | …/incidents/:id/acknowledge | responder+ | → `Incident` (200 if already acked); 409 `invalid-transition` |
| POST | …/incidents/:id/unacknowledge | responder+ | → `Incident` |
| POST | …/incidents/:id/resolve | responder+ | `{resolution?}` → `Incident` |
| POST | …/incidents/:id/reopen | responder+ | 409 `reopen-window-expired` |
| POST | …/incidents/:id/escalate | responder+ | page next level now |
| POST | …/incidents/:id/responders | responder+ | `{userId,message?}` |
| GET | …/incidents/:id/timeline | viewer+ | page of `TimelineEvent` (oldest first; UI shows newest first) |
| POST | …/incidents/:id/notes | responder+ | `{body}` (Markdown) → `TimelineEvent` |
| POST | …/incidents/:id/status-updates | responder+ | `{phase,message}` → `TimelineEvent` |
| GET | …/incidents/:id/alerts | viewer+ | page of `Alert` |
| GET | …/incidents/:id/deliveries | viewer+ | `Delivery[]` |
| GET | …/incidents/export.csv | viewer+ | same filters; file download |
| POST | …/incidents/acknowledge | responder+ | bulk `{ids: ID[]}` → `{results:{id,ok,problem?}[]}` |

### Escalation policies & schedules
| Method | Path | Auth | Notes |
|---|---|---|---|
| GET / POST | …/escalation-policies | viewer+ / admin+ | `{name,repeat,levels:[{delayMinutes,targets:[{type,id}]}]}` |
| GET / PUT / DELETE | …/escalation-policies/:id | viewer+ / admin+ / admin+ | delete → 409 `in-use` with `services` |
| GET / POST | …/schedules | viewer+ / admin+ | `Schedule` without ids/overrides |
| GET / PUT / DELETE | …/schedules/:id | viewer+ / admin+ / admin+ | |
| GET | …/schedules/:id/oncall?at= | viewer+ | `OnCall` |
| GET | …/schedules/:id/shifts?from&to | viewer+ | `{layers:{name,shifts:Shift[]}[], overrides:Shift[], final:Shift[]}` (max 35 days) |
| POST | …/schedules/:id/overrides | responder+ (self) / admin+ | `{userId,start,end}` |
| DELETE | …/schedules/:id/overrides/:oid | creator / admin+ | |
| GET | …/oncall | viewer+ | `{schedule:{id,name,timeZone}, now:OnCall, next:OnCall}[]` |

### Slack, webhooks, status pages
| Method | Path | Auth | Notes |
|---|---|---|---|
| GET | …/slack | admin+ | `{connected:boolean, teamName?:string}` |
| GET | …/slack/install | admin+ | redirect (open in same tab) |
| DELETE | …/slack | admin+ | disconnect |
| GET / POST | …/webhooks | admin+ | `WebhookEndpoint` (secret shown once) ; 422 `url-not-allowed` |
| PATCH / DELETE | …/webhooks/:id | admin+ | |
| POST | …/webhooks/:id/rotate-secret · /test | admin+ | |
| GET | …/webhooks/:id/deliveries | admin+ | page of `WebhookDelivery` |
| POST | …/webhooks/:id/deliveries/:did/redeliver | admin+ | |
| GET / POST | …/status-pages | viewer+ / admin+ | `{slug,title,components:[{name,serviceIds}]}` |
| GET / PATCH / DELETE | …/status-pages/:id | viewer+ / admin+ | PATCH may include `componentOverrides` |
| GET | /v1/public/status/:slug | public | `PublicStatus` (ETag) |
| GET | /v1/public/status/:slug/uptime | public | `Uptime` (90 days) |
| POST | /v1/public/status/:slug/subscribe | public | `{email}` → 202 |
| POST | /v1/public/subscriptions/confirm · /unsubscribe | public | `{token}` |

### Postmortems & uploads
| Method | Path | Auth | Notes |
|---|---|---|---|
| POST | …/incidents/:id/postmortem | responder+ | create if none |
| GET | …/postmortems | viewer+ | filters `status`, `overdue=true` |
| GET / PATCH | …/postmortems/:id | viewer+ / author or admin+ | 409 `published` |
| POST | …/postmortems/:id/submit · /publish | author or admin+ · admin+ | |
| POST / PATCH / DELETE | …/postmortems/:id/action-items[/:itemId] | responder+ | |
| POST | …/uploads/presign | responder+ | `{purpose:"postmortem",postmortemId,fileName,contentType,size}` → `{uploadId,url,method:"PUT",headers,expiresAt}`. Browser PUTs the file to `url` directly |
| POST | …/uploads/:uploadId/complete | responder+ | attaches to postmortem |
| GET | …/uploads/:uploadId/url | viewer+ | `{url,expiresAt}` short-lived download URL |

### Analytics, reports, audit
| Method | Path | Auth | Notes |
|---|---|---|---|
| GET | …/analytics/summary?from&to&teamId | viewer+ | `AnalyticsSummary` |
| GET | …/analytics/services?from&to | viewer+ | `{service, incidents, mttaSeconds, mttrSeconds}[]` |
| GET | …/analytics/volume?from&to&interval=day\|week | viewer+ | `{bucket:ISO} & Record<Severity,number>[]` |
| GET | …/analytics/noisy-services?from&to | viewer+ | `{service, alertCount, incidentCount}[]` (top 10) |
| GET / PUT | …/report-settings | admin+ | `{weeklyEnabled,recipients:("owners"\|"admins")[]}` |
| GET | …/audit-logs?actorId&action&from&to | admin+ | page of `AuditEntry` |

## Real-time (Socket.IO)

Connect to the API origin, path `/socket.io`, `auth: { token }`. The server joins the socket to `org:<orgId>` for each membership.

| Event | Direction | Payload |
|---|---|---|
| `join:incident` / `leave:incident` | client → server | `{incidentId}`; ack `{ok, error?}` |
| `incident.created` | server → client | `IncidentSummary` (+ `orgId`) |
| `incident.updated` | server → client | `Incident` (+ `orgId`) |
| `incident.timeline` | server → client | `{incidentId, event: TimelineEvent}` |
| `presence.changed` | server → client | `{incidentId, viewers: UserRef[]}` |
| `oncall.changed` | server → client | `{scheduleId}` |

Client rule: real-time events **patch the TanStack Query cache** (`setQueryData`) for detail queries and **insert/update** rows in list queries that match the current filters; on reconnect, invalidate active incident queries (events are not replayed).
