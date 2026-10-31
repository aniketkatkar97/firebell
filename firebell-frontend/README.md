# Firebell frontend kit for Claude Code

Everything Claude Code needs to build the whole Firebell UI while you focus on the backend.

| File | Goes to | What it is |
|---|---|---|
| `CLAUDE.md` | `frontend/CLAUDE.md` | Standing rules: stack, structure, conventions, definition of done |
| `docs/design-system.md` | `frontend/docs/` | Tokens (light + dark), type, components, motion, accessibility, copy |
| `docs/design-reference.html` | `frontend/docs/` | Visual reference: incident list, incident detail, public status page |
| `docs/screens.md` | `frontend/docs/` | Every screen: layout, data, interactions, states, "done when" |
| `docs/api-contract.md` | `frontend/docs/` | Endpoints, TypeScript types, auth flow, real-time events |
| `PROMPT.md` | paste into Claude Code | The kickoff prompt (7 phases, self-checking, resumable) |

## How to use

1. Copy `CLAUDE.md` and `docs/` into your repo's `frontend/` folder (create the folder if it doesn't exist yet) and commit them.
2. Start Claude Code from the **repo root** (so it can also read `backend/openapi.json` later).
3. Paste the contents of `PROMPT.md`.
4. It works phase by phase, committing after each one and logging progress in `frontend/docs/ui-progress.md`. If a session ends, paste the prompt again: it resumes from the first unfinished phase.
5. Try it with `yarn dev:mock` and log in as `priya@acme.dev` / `firebell-demo`. Use the Simulator button (bottom-left) to fire alerts and watch real-time updates.
6. When your backend is up, follow `frontend/docs/switch-to-real-api.md` (written in Phase 7).

Keep an eye on `frontend/docs/contract-drift.md`: it lists every place the UI needed something the API contract didn't define, so you can decide on the backend side.
