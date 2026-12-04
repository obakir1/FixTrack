# FixTrack: Campus Maintenance Request Tracker

Course project for CSE362c / CSE5531 (Fall 2026). Students and staff report campus facility
problems; maintenance staff review and resolve them. The approved proposal is the spec:
do not add features outside the scope below.

## Stack (fixed, no alternatives)
- Front end: HTML, CSS, vanilla JavaScript (ES modules). No React/Vue/Tailwind/build tools.
- Server/API: Node.js + Express, REST, JSON.
- Data: SQLite stored as a file, so data survives a server restart.
- Responsive layout that works at narrow (phone) and wide (desktop) widths.

## Out of scope (never add)
Email/SMS notifications, file or photo uploads, payments, real university SSO,
mobile app, cloud hosting, AI features.

## The three required user journeys

### J1 Browse / discover
- Request list with keyword search and filters: status, building, category, priority.
- `GET /api/requests?q=...&status=open&building=B2&category=...&priority=...` returns JSON.
- Clicking a request opens its detail view: `GET /api/requests/:id`.
- The rendered list must match the JSON response exactly.

### J2 Create / submit
- "Report an issue" form: title, building, category, priority, description.
- `POST /api/requests`. Server-side validation (browser validation is a convenience only):
  - title required, 5-100 characters
  - building, category, priority must be from the allowed values (see below)
  - description at most 500 characters
  - if priority is Urgent, description must be at least 20 characters
- Valid: save with status "Open", return `201 Created` with the new record.
- Invalid: return `400` with per-field error messages; the UI shows each next to its field.

### J3 Review / update
- `PATCH /api/requests/:id/status` with the next status and a note.
- Only logged-in users with role `maintenance` may do this; anyone else gets `403 Forbidden`.
  The role check happens on the server for every update.
- Status only moves forward one step: Open -> In Progress -> Resolved.
  Skipping (Open -> Resolved) or going backwards (reopening) is rejected with `400`.
- The new status and note appear in the detail view and in the list.

## Allowed values (defined once in server/validation.js; change them there only)
- Buildings: B1, B2, B3, B4, B5, B6
- Categories: Electrical, Plumbing, AC, IT/Projector, Furniture, Other
- Priorities: Low, Medium, High, Urgent
- Statuses: Open, In Progress, Resolved

## Roles
- `requester`: students and non-maintenance staff. Can browse, view and create requests.
- `maintenance`: can do everything a requester can, plus status updates.
- Login is simple (seeded demo users, no real SSO). Decided: token login. `POST /api/auth/login`
  returns a random token stored in the `sessions` table (expires after 12 h); the client sends
  `Authorization: Bearer <token>`. Passwords hashed with scrypt from `node:crypto`.
- Not logged in -> `401`; logged in with the wrong role -> `403`. Browsing (list/detail) is public;
  creating a request requires login.
- Dependencies: express, better-sqlite3 only.

## Conventions
- Keep validation rules in one server module and reuse them; never trust client input.
- Use parameterized SQL queries only (no string-built SQL).
- Consistent error JSON shape, e.g. `{ "errors": { "title": "Title must be 5-100 characters" } }`.
- Small, focused commits; one feature or fix per commit, clear commit message.
- Each journey needs evidence for the report: screenshots, the HTTP request/response,
  the database row, and (J2) proof the record survives a restart.

## How Claude should work on this repo
- Explain what you changed and why, briefly, so the team can defend the code in the demo.
- Ask before adding any new npm dependency.
- Run the server and test endpoints (e.g. with curl) after changes to API code.
- When finishing a journey, list the exact steps to capture its evidence.
