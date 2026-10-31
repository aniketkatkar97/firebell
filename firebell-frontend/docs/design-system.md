# Firebell design system

Firebell is used under pressure, often at 3 a.m. on a phone. Every design decision serves three goals:

1. **What needs attention is obvious at a glance.** Severity and status are encoded in colour *and* shape *and* text, never colour alone.
2. **The next action is one click or one key away.** Acknowledge is always the primary button while an incident is triggered.
3. **Calm by default, loud only when it matters.** Neutral graphite UI; the signal red is reserved for the brand mark, primary actions and triggered/SEV1 states.

`docs/design-reference.html` renders the incident list, incident detail and public status page with these exact tokens. Open it in a browser and match it. When this document and the reference disagree, this document wins.

---

## 1. Stack for UI

- **Tailwind CSS v4** with the tokens below declared as CSS variables and mapped in `@theme`.
- **shadcn/ui** (Radix primitives) for accessible building blocks: Button, Dialog, Sheet, DropdownMenu, Popover, Command (⌘K), Tabs, Tooltip, Select, Combobox, Checkbox, Switch, Toast (sonner), Skeleton, Table, Avatar, Badge. Restyle every component to these tokens: no default shadcn look (no zinc palette, no `rounded-lg` everywhere).
- **lucide-react** for icons, 16 px, stroke 1.75.
- **Recharts** for charts. **TanStack Table** for data tables. **dnd-kit** for drag reordering (escalation levels).

## 2. Colour tokens

Define all tokens on `:root` (light), redefine them for dark. Theme = system by default, with a user toggle (light / dark / system) stored in `localStorage` as `firebell-theme` and applied as `data-theme` on `<html>`. Dark is the expected default for most on-call users, so design both with equal care.

| Token | Light | Dark | Use |
|---|---|---|---|
| `--bg` | `#F6F7F9` | `#0F1115` | App background |
| `--surface` | `#FFFFFF` | `#171A20` | Panels, sidebar, top bar, tables |
| `--surface-2` | `#F0F2F5` | `#1E222A` | Hover rows, inputs, table headers |
| `--sunken` | `#EBEEF2` | `#13161B` | Code blocks, wells |
| `--ink` | `#14171C` | `#E9ECF1` | Primary text |
| `--ink-2` | `#4A5260` | `#B1B8C4` | Secondary text |
| `--ink-3` | `#666E7B` | `#808999` | Labels, metadata, placeholders |
| `--line` | `#DDE1E7` | `#2A2F39` | Borders |
| `--line-2` | `#EBEEF2` | `#20242C` | Row separators |
| `--brand` | `#C8372D` | `#FF6E5E` | Primary buttons, active nav, focus ring |
| `--brand-ink` | `#9E2A22` | `#FF9A8E` | Brand-coloured text on soft backgrounds |
| `--brand-soft` | `#FBE9E7` | `#3A1F1C` | Active nav background, callouts |
| `--on-brand` | `#FFFFFF` | `#1A0A08` | Text on `--brand` |

### Semantic: severity (badge = background + foreground)

| Severity | Meaning | Light bg / fg | Dark bg / fg |
|---|---|---|---|
| SEV1 | Critical, customer-facing outage | `#C8372D` / `#FFFFFF` (solid) | `#FF6E5E` / `#1A0A08` (solid) |
| SEV2 | Major degradation | `#FDEBDD` / `#A4470C` | `#3B2414` / `#FFAD73` |
| SEV3 | Minor, limited impact | `#FBF1DE` / `#8A5A08` | `#352A15` / `#E3A948` |
| SEV4 | Low / informational | `#EBEEF2` / `#4A5260` | `#252A33` / `#B1B8C4` |

SEV1 is the only *solid* badge, so it reads as different even in greyscale.

### Semantic: incident status (colour + marker shape + label, always all three)

| Status | Colour (light / dark) | Marker |
|---|---|---|
| Triggered | `#C8372D` / `#FF6E5E` | Filled circle, pulsing ring (static under reduced motion) |
| Acknowledged | `#966210` / `#E3A948` | Filled rounded square |
| Resolved | `#23845A` / `#4FC28C` | Hollow circle (2 px ring) |

Other semantics: `--ok` `#23845A`/`#4FC28C`, `--warn` `#966210`/`#E3A948`, `--info` `#2F5FB3`/`#7FA8F0`, each with a `-soft` background (`#E4F3EC`/`#16302A`, `#FBF1DE`/`#352A15`, `#E6EEFB`/`#1A2640`).

Public status page component states map to: Operational = resolved green, Degraded = SEV3 amber, Partial outage = SEV2 orange, Major outage = SEV1 red, Maintenance = info blue.

Contrast: all text/background pairs above meet WCAG AA (4.5:1 for body text). Verify any new pair you introduce.

## 3. Typography

| Role | Family | Use |
|---|---|---|
| UI | **IBM Plex Sans** 400/500/600 | Everything by default |
| Data | **IBM Plex Mono** 400/500 | Incident numbers, timestamps, durations, IDs, keys, counts, code. Always `font-variant-numeric: tabular-nums`. |
| Display | **Bricolage Grotesque** 800 (600 for small) | Page titles, incident title, big analytics numbers, public status page logo. Nowhere else. |

Load from Google Fonts with `display=swap`, with system fallbacks (`system-ui, -apple-system, "Segoe UI", sans-serif` / `ui-monospace, Menlo, monospace`).

Scale (px / line-height): 12/16 (meta, uppercase labels with `letter-spacing: .07em`), 13/18 (secondary), **14/20 (base)**, 16/24 (prose such as postmortems), 20/26, 24/30 (page title), 26–32 (incident title, stat numbers). Titles use `text-wrap: balance` and `letter-spacing: -0.015em`.

## 4. Layout & spacing

- 4 px spacing grid. Common gaps: 4, 8, 12, 16, 20, 24.
- Radius: `6px` controls (buttons, inputs, chips), `10px` panels, cards, tables, dialogs; `999px` pills and avatars. Don't round everything the same.
- Borders separate things; shadows only for floating layers (popovers, dialogs, toasts, command palette): `0 8px 28px rgba(20,23,28,.12), 0 1px 3px rgba(20,23,28,.08)` light; stronger in dark.
- **App shell:** sidebar 232 px (collapsible to icons at 64 px), top bar 52 px, content padding 20–24 px, max content width none for tables, 760 px for forms and prose.
- **Breakpoints:** `≥1100` full (incident detail has a 320 px right rail); `900–1100` rail stacks under the main column; `<900` sidebar becomes a drawer opened from a menu button in the top bar and tables become card lists; `<560` hide keyboard hints and secondary meta. The incident list, incident detail and the Acknowledge/Resolve actions must work perfectly at 375 px.

## 5. Components & patterns

**Buttons:** primary (brand fill), secondary (surface + border), ghost (text only), destructive (brand-ink text, confirm in a dialog). Height 32 px (28 px compact). Show a keyboard hint `<kbd>` inside primary incident actions on desktop. Loading = spinner replaces icon, button keeps its width.

**Severity badge / Status pill / Age:** shared components `<SeverityBadge>`, `<StatusPill>`, `<RelativeTime live>` (ticks every second under 1 h, every minute after; full timestamp in a tooltip in the viewer's time zone *and* UTC).

**Tables:** 44 px rows, sticky header, row hover `--surface-2`, whole row clickable (a real link), checkbox column for bulk actions. Numbers right-aligned in mono. New rows arriving via real-time get a 2.4 s `--brand-soft` fade highlight and are announced via an `aria-live="polite"` region ("New SEV1 incident: Checkout error rate > 5%").

**Filters:** dashed "+ Filter" chips that become solid when set, with ✕ to clear; state lives in the URL query string so views are shareable.

**Timeline:** mono time column (72 px), 22 px icon circle on a connecting line, text with the actor in semibold. Icon backgrounds: red soft = triggered, ok soft = paged/delivered/resolved, warn soft = escalated, neutral = notes and grouping. Notes render Markdown in a bordered well.

**Escalation stepper:** numbered circles: done = solid ink, next = brand ring with a live countdown, future = neutral.

**Forms:** label above field, helper text below in `--ink-3`, error text in `--brand-ink` with an icon, validated with Zod via react-hook-form on blur and on submit. Server problem+json `errors[]` map onto fields. Primary action bottom-right; destructive actions isolated in a "Danger zone" panel.

**Empty states:** one sentence of what this is, one primary action. No illustrations. Example: "No open incidents. Alerts from your integrations will appear here." `[Send a test alert]`.

**Loading:** skeletons shaped like the content (table rows, timeline items), never full-page spinners. Mutations are optimistic where safe (ack, resolve, notes) with rollback + toast on error.

**Errors:** inline panel showing the problem `title`, `detail`, and a copyable `requestId`. 404 for another tenant's resource shows a plain "Not found" page. Offline / socket disconnected: a slim banner under the top bar: "Live updates paused. Reconnecting…".

**Toasts (sonner):** bottom-right desktop, top on mobile; success messages say exactly what happened ("INC-482 acknowledged"), with Undo where the API allows (unacknowledge).

**Command palette (⌘K / Ctrl K):** jump to incident by number or title, navigate to any page, run actions on the current incident, switch org, toggle theme.

**Keyboard shortcuts:** `g i` incidents, `g o` on call, `g s` schedules, `/` focus search, `?` shortcut help. On incident detail: `A` acknowledge, `R` resolve, `E` escalate, `N` focus note composer, `⌘↵` submit note. Shortcuts never fire while typing in inputs.

## 6. Motion

150 ms ease-out for hover/press/open; 200 ms for drawers and dialogs. Only two "living" motions: the triggered pulse and the new-row highlight. Respect `prefers-reduced-motion: reduce` by disabling both and all transitions over 100 ms.

## 7. Accessibility (WCAG 2.2 AA)

Visible focus ring everywhere (`2px solid var(--brand)`, offset 2 px). Full keyboard operation including the schedule timeline (overrides can be created via a form, not only drag). Semantic landmarks (`nav`, `main`, `header`), labelled icon buttons, `aria-live` for real-time changes, minimum 24×24 px targets (44×44 on touch for incident actions). Never convey state by colour alone.

## 8. Voice & copy

Name things by what users recognise: "Acknowledge", "Escalate now", "On call now", "Integrations". Buttons say exactly what happens. Times are shown in the viewer's time zone with the zone abbreviation (`02:14 IST`); schedules show both the schedule's zone and the viewer's. Durations: `5m 12s`, `2h 10m`, `3d 4h`. Incident numbers always `INC-482` in mono. Errors say what went wrong and what to do next, no apologies.
