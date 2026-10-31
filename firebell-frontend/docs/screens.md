# Firebell screens

Every screen below lists its **route**, **purpose**, **layout**, **data** (endpoints from `docs/api-contract.md`), **interactions**, **states**, and **done when**. All org routes live under `/orgs/:orgId` and use the app shell. Role gating in the UI is a convenience only; the server enforces permissions, so always handle 403/404 gracefully.

Shared states every data screen must implement: loading skeleton, empty state (one sentence + one action), error panel (problem `title`, `detail`, copyable `requestId`, Retry), and "no permission" (hide the action, or show it disabled with a tooltip explaining the required role).

---

## 0. App shell

- **Sidebar** (232 px, collapsible to 64 px icons; drawer under 900 px): logo; org switcher (name + your role, dropdown lists memberships and "Create organization"); nav: Incidents (live badge = triggered count), On call now, Services, Escalation policies, Schedules, Postmortems (badge = overdue count), Analytics, Status pages; group "Organization": Teams & members, Webhooks, Audit log (admin+), Settings. Footer: avatar, name, email → menu (Profile, Theme: Light / Dark / System, Keyboard shortcuts, Log out).
- **Top bar** (52 px): menu button (mobile), search field that opens the command palette (⌘K), **on-call chip** (green live dot: "You're on call · Payments primary · until Fri 09:00", or neutral "Not on call · next: Mon 09:00"; click → On call now), avatar.
- **Connection banner** under the top bar when the socket is disconnected: "Live updates paused. Reconnecting…".
- **Global listeners:** `incident.created` for a SEV1/SEV2 → toast with "View" action + `aria-live` announcement; update sidebar badge and document title prefix `(1) Firebell`.
- **Command palette:** search incidents (by number "482" or title), go to any page, actions for the current incident (Acknowledge, Resolve, Escalate), switch org, toggle theme.
- **Shortcut help dialog** (`?`).

## 1. Authentication (public, no shell, centered 400 px card)

| Route | Behaviour |
|---|---|
| `/login` | Email + password. On `totp-required`, swap to a 6-digit code step (auto-submit on 6 digits, "Use a recovery code" link). Generic error "Email or password is incorrect". Handles `?next=`. On 429 show "Too many attempts, try again in N minutes" from `Retry-After`. |
| `/signup` | Name, email, password (min 12, strength hint), confirm password (Zod `.refine`). Success → "Check your email" screen. |
| `/verify-email?token=` | Calls verify, then success → continue to `/orgs/new` or the invite in progress. |
| `/forgot-password`, `/reset-password?token=` | Always show "If an account exists, we've sent a link". Reset → success → login. |
| `/invite/:token` | Shows org name and role; if logged in with the matching email → Accept; otherwise "Log in / Sign up as arjun@acme.dev". `email-mismatch` → explain and offer to log out. |
| `/orgs/new` | Name, slug (auto-generated, editable, live availability on blur), time zone (searchable IANA select, default browser zone). |
| `/` | Redirect: no memberships → `/orgs/new`; else last-used org (localStorage) → `/orgs/:orgId/incidents`. |

Done when: session restores on reload via refresh; logging out in one tab logs out others (BroadcastChannel); all forms are keyboard-only usable.

## 2. Incident list — `/orgs/:orgId/incidents` (match the design reference)

- **Header:** title "Incidents", buttons "Acknowledge selected" (enabled when rows selected) and "New incident" (responder+).
- **Status tabs:** Open (triggered + acknowledged, default) · Triggered · Acknowledged · Resolved · All, each with a count from `X-Total-Counts`.
- **Filters:** chips for Severity, Service, Team, Assignee (incl. "Me" and "Unassigned"), Date range; search box (`q`). All filter state in the URL.
- **Table columns:** select · Sev badge · Number (mono) · Title + "Service · Team" subline · Status pill (triggered rows also show "L3 in 9:48" countdown, or "Escalation exhausted" in red) · Assignee (avatar + name, or "Unassigned") · Alerts (mono, right) · Age (live relative time, right). Row = link to detail. Infinite scroll with cursor ("Load more" button fallback).
- When the Open tab is shown, resolved incidents from the last 24 h appear under a "Resolved in the last 24 hours" divider (dimmed).
- **Real-time:** new matching incidents slide in at top with highlight; updates move rows between tabs; counts update.
- **Bulk acknowledge:** confirm count, show per-row failures.
- **Mobile:** card list (sev + number + status on line 1, title, service · assignee · age · alerts), swipe not required; tap → detail.
- **Empty (Open tab):** "No open incidents. Alerts from your integrations will appear here." + "Send a test alert" (opens a dialog to pick a service with an integration → `test-alert`).
- **"New incident" dialog:** title, service (combobox), severity (segmented SEV1–SEV4 with descriptions), description (Markdown). Creates then navigates to detail.

Done when: filters round-trip through the URL; real-time insert/update works with MSW simulation; table → cards below 900 px; tab counts stay correct.

## 3. Incident detail — `/orgs/:orgId/incidents/:id` (match the design reference)

- **Header:** breadcrumb, title (inline-editable for responder+), meta row: Sev badge, Status pill, service, "Started 02:14:07 IST · open for 5m 12s" (live), "N alerts grouped".
- **Action toolbar** (sticky under top bar on scroll):
  - triggered → **Acknowledge** (primary, `A`), Resolve (`R`), Escalate now (`E`), Add responder, ⋯ (Change severity, Copy link, Create postmortem).
  - acknowledged → **Resolve** (primary), Unacknowledge, Escalate now, Add responder, ⋯.
  - resolved → **Reopen** (if within 7 days), Create/View postmortem.
  - Right side: presence avatars "Priya and Arjun are viewing".
  - Resolve opens a small popover with an optional resolution note.
- **Main column, tabs:**
  - **Timeline** (default): composer on top with segmented "Internal note" / "Public update". Public update adds a phase select (Investigating / Identified / Monitoring / Resolved) and a warning callout "Visible on Acme Status to customers". Notes are Markdown with preview. Events newest first; event rendering per `TimelineEvent.type` (icon + sentence + subline), grouped consecutive `alert.grouped` events collapsed ("+2 more alerts grouped"). Paginate older events.
  - **Alerts (n):** table of grouped alerts (time, status, summary, labels as small mono chips); click → side sheet showing normalized fields and raw JSON (collapsible, copy button).
  - **Deliveries (n):** who was paged, channel icon, status (queued/sent/failed with error), attempts, time.
- **Right rail (320 px):**
  - **Details:** severity (change via dropdown, responder+), service (link), team, assignee (select from members; "Assign to me"), responders (avatars + "Add"), dedup key (mono, copy).
  - **Escalation:** policy name (link) and stepper of levels: done (paged time + who), next (live countdown), future; "Escalation exhausted" state in red with "Escalate now" hint.
  - **Status page:** for each status page showing this service: "Shown on Acme Status as Major outage · Checkout" + "Post public update" (focuses composer in public mode).
  - **Postmortem:** "Required for SEV1/SEV2" note, or link to the draft with due date.
- **Real-time:** join `incident:<id>` room on mount, leave on unmount; patch incident & timeline from events; presence from `presence.changed`.
- **Optimistic actions:** ack/resolve update the UI immediately, roll back with a toast on error; on 409 `invalid-transition`, refetch and show the problem detail.
- **Keyboard:** A / R / E / N, `⌘↵` submit, `Esc` closes popovers.
- **Mobile:** toolbar becomes a sticky bottom action bar with the primary action large (min 44 px) and "More" sheet; rail panels render below the timeline in this order: Escalation, Details, Status page, Postmortem.

Done when: every action works by mouse, keyboard and on a 375 px screen; state changes from another tab appear within 2 s; a 409 is handled without a broken UI.

## 4. On call now — `/orgs/:orgId/oncall`

Card grid, one per schedule: schedule name + zone, **now** (avatar, name, "until Fri 09:00 (your time) · 09:00 IST schedule time"), **next** (name, from), "Take a shift" button (responder: creates an override for yourself, opens the override dialog). Highlight cards where *you* are on call. Updates on `oncall.changed`.

## 5. Services — `/orgs/:orgId/services`, `/services/:id`

- **List:** table: name, team, escalation policy, open incidents (badge), last alert time. "New service" (admin+).
- **Detail tabs:**
  - **Overview:** open incidents for this service (compact list), recent alerts.
  - **Integrations:** list (name, type icon, key prefix mono, last used). "Add integration" dialog: name + type (Generic / Prometheus Alertmanager / GitHub Actions with a one-line description each). On success show a **one-time secret panel**: ingest URL and signing secret with copy buttons, a ready-to-paste config snippet for the chosen type (Alertmanager `webhook_configs` YAML, GitHub webhook settings, or a `curl` example with the HMAC header), and a required "I've saved these" checkbox before closing. Rotate (confirm, shows new secret once) and Revoke (destructive confirm).
  - **Settings:** form for name, description, team, escalation policy, default severity, auto-resolve switch, ack timeout (off / minutes), grouping labels (tag input), Slack channel ID. Danger zone: delete (blocked with explanation if open incidents).

## 6. Escalation policies — list + `/escalation-policies/:id` editor

- List: name, levels count, repeat, used by N services.
- Editor (admin+; read-only for others): vertical list of level cards: "Level 1 · notify [targets] · then wait [5] minutes", target picker = combobox grouped by Schedules / Users / Teams with avatars/icons; add/remove targets; drag handle to reorder (dnd-kit, with keyboard reordering); "Add level"; repeat select (Don't repeat / 1 / 2 / 3 times). A live **preview sentence** under the editor: "Page Payments primary immediately. If no one acknowledges within 5 min, page Payments secondary and Rohan. After 10 min, page the Payments team. Repeat once." Validation from the API's rules (1–10 levels, delay 1–1440). Save is a PUT of the whole policy; show "Used by Checkout API, Search API".

## 7. Schedules — list + `/schedules/:id`

- List: name, time zone, who's on call now.
- Detail: header with name, zone, "On call now: Priya (until Fri 09:00)".
  - **Timeline** (custom component, the most complex UI piece): 14-day horizontal view (prev/next/today, 1-day/7-day/14-day zoom), rows: each layer, Overrides, **Final schedule**. Shifts are bars coloured by person (stable colour per user), labelled with name when wide enough, tooltip with exact start/end in both the viewer's zone and the schedule's zone. A vertical "now" line. Day headers in the selected display zone (toggle: My time zone / Schedule time zone). DST days render correctly (23 h / 25 h days). Data from `/shifts`.
  - **Create override:** drag on the Final row (desktop) or the "Add override" button (form: person, start, end, with zone shown). Responders can only choose themselves.
  - **Layers editor** (admin+): per layer: name, rotation (daily/weekly), handoff time, start date, participants (sortable list), optional restrictions (days + from/to). Save → PUT.
  - Overrides list below the timeline with delete.

## 8. Postmortems — list + `/postmortems/:id`

- List: incident (number + title), severity, status chip (Draft / In review / Published), author, due date (red "Overdue by 2 days" when late), action items done/total. Filters: status, overdue.
- Editor: two-column on desktop: left is the document (sections Summary, Customer impact, Root cause, Timeline, What went well, What went poorly) each a Markdown editor with preview toggle and autosave (debounced PATCH, "Saved 10s ago" indicator, conflict → reload prompt); right rail: incident link + key facts (duration, MTTA, severity), status + workflow buttons (Submit for review, Publish (admin+)), **action items** (text, owner select, due date, done checkbox), attachments (drag & drop images → presign → PUT with progress bar → complete; insert into the focused section as Markdown image). Timeline section has "Import from incident timeline". Published = read-only except action item checkboxes; show a banner.

## 9. Analytics — `/orgs/:orgId/analytics`

Range picker (Last 7 / 30 / 90 days, custom) + team filter, in the URL. Row of 4 stat tiles (Display font numbers): Incidents (with SEV split mini-bar), MTTA, MTTR, % acknowledged within 5 min; each with change vs previous period. Charts: stacked weekly volume by severity (bar chart, severity colours, legend), MTTA/MTTR per service (horizontal bars, sortable table toggle). Noisy services table (alerts, incidents, alerts per incident). Empty state for new orgs.

## 10. Status pages — list + `/status-pages/:id`

- List: title, slug (public URL with copy + open), components count, subscribers, current overall status.
- Editor (admin+): title, slug (availability check), components list (name + service multi-select, reorder), per-component manual override (status + until), live **preview** pane rendering the public page component. Danger zone delete.

## 11. Public status page — `/status/:slug` (public, no app shell)

Match the design reference: logo/title, Subscribe button, overall banner (solid colour by worst status, or calm "All systems operational" in ok-soft), active incidents with their public updates (phase + message + time in the visitor's zone), components with status and **90-day uptime bars** (tooltip: date, uptime %, worst status; legend with uptime %), subscribe form (email → "Check your inbox to confirm"), "Powered by Firebell". Also `/status/:slug/confirm?token=` and `/status/:slug/unsubscribe?token=` pages (POST on load, show result). Polls every 30 s (no auth socket). Must be fast and accessible; respects theme.

## 12. Teams & members — `/orgs/:orgId/members`, `/teams`

- Members tab: table (avatar, name, email, role select for admin+, joined, remove). Rules shown inline (can't promote above own role, last owner protected; show server errors clearly). "Invite people" dialog: multiple emails (tag input) + role → list of pending invitations with resend/cancel.
- Teams tab: cards with members (avatars), edit dialog (name, member multi-select).

## 13. Webhooks — list + `/webhooks/:id`

List: URL (truncate middle), events, status (Active / Disabled with reason), failures. Create dialog: URL, description, event checkboxes (with descriptions); shows signing secret once + verification snippet (Standard Webhooks). Detail: settings, rotate secret, Send test, **delivery log** table (event, status, response code, duration, attempts expandable, next retry, Redeliver).

## 14. Audit log — `/orgs/:orgId/audit-log` (admin+)

Filters: actor, action (grouped select), date range. Table: time, actor, action (human sentence, e.g. "changed Arjun's role from responder to admin"), target, expandable diff (before → after per field, mono), IP, request ID (copy).

## 15. Org settings — `/orgs/:orgId/settings`

Sections: General (name, time zone), Slack (Connect button → `/slack/install`; connected state shows workspace name + Disconnect), Weekly report (switch + recipients), Danger zone (Delete organization: dialog requires typing the slug, then shows the deletion saga progress: steps with status, polling `GET …/deletion`).

## 16. Profile — `/me`

Tabs: **Profile** (name, time zone), **Contact methods** (email list with verify state; Slack linked state; push: "Enable notifications on this device" → Notification permission + service worker subscribe → POST; per-method "Send test"), **Notification rules** (matrix per severity: rows SEV1–SEV4, each a list of steps channel + delay, add/remove, reset to defaults), **Security** (password change link via reset, 2FA setup: QR (`qrSvg`) + code → show 10 recovery codes once with copy/download-as-text; disable), **Sessions** (device, IP, last used, current badge, revoke).

## 17. Errors & misc

`/404`, generic error boundary (with requestId when available), "Organization is being deleted" blocking page when `org.status === "deleting"`.
