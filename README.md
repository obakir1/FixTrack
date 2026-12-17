# FixTrack: Campus Maintenance Request Tracker

Students and staff report campus facility problems; maintenance staff review and resolve them.
CSE362c / CSE5531, Fall 2026.

Stack: HTML/CSS/vanilla JS (ES modules) · Node.js + Express (REST/JSON) · SQLite file (`better-sqlite3`).

## Run it

```bash
npm install
npm start            # http://localhost:3000
```

On first start the database file `data/fixtrack.db` is created and filled with demo users and
sample requests. Other commands:

```bash
npm run seed         # add demo data if the database is empty
npm run reset        # DELETE all data and re-seed
npm run db           # show the requests and status_updates tables (read-only)
npm run db -- "SELECT * FROM requests WHERE id = 3"
```

Environment variables (optional): `PORT` (default 3000), `FIXTRACK_DB` (path to the database file).

## Tests

```bash
npm test
```

Uses Node's built-in test runner (no extra packages). `tests/validation.test.js` checks every rule
at its boundaries; `tests/api.test.js` starts the real server on a free port with a temporary
database (your `data/fixtrack.db` is never touched) and walks through J1, J2 and J3, including
401/403/400/404 cases and stopping and restarting the server to prove data persists.
The test output is good evidence for the report.

### Demo users (password `demo1234` for all)

| Username | Role |
|---|---|
| `student1` | requester |
| `staff1` | requester |
| `maint1` | maintenance (can update status) |

## Project layout

```
server/
  index.js          Express app: JSON body, /api routes, static front end, JSON error handler
  db.js             opens the SQLite file and applies schema.sql
  schema.sql        tables: users, sessions, requests, status_updates
  validation.js     allowed values + every validation rule (single source of truth)
  auth.js           password hashing, login tokens, requireLogin / requireRole middleware
  seed.js           demo users and sample requests
  query.js          read-only database queries for evidence (npm run db)
  routes/           auth.js, meta.js, requests.js
public/
  index.html        J1 list, search and filters        (js/list.js)
  request.html      J1 detail + J3 status form         (js/detail.js)
  new.html          J2 "Report an issue" form          (js/new.js)
  login.html        login                              (js/login.js)
  js/api.js         fetch wrapper (adds token, returns { ok, status, data })
  js/ui.js          shared helpers; user text is always inserted as text, never as HTML
  css/styles.css    mobile-first; wider layout from 720px and 1000px
```

## API

All errors have the shape `{ "errors": { "<field>": "<message>" } }`.

| Method & path | Who | Result |
|---|---|---|
| `POST /api/auth/login` `{username, password}` | anyone | `200 {token, user}` · `400` · `401` |
| `POST /api/auth/logout` | logged in | `204` |
| `GET /api/auth/me` | logged in | `200 {user}` · `401` |
| `GET /api/meta` | anyone | allowed values and length limits |
| `GET /api/requests?q=&status=&building=&category=&priority=` | anyone | `200 {count, requests}` · `400` bad filter value (values ignore case: `status=open` works) |
| `GET /api/requests/:id` | anyone | `200` request + `history` · `404` |
| `POST /api/requests` | logged in | `201` new record (status always `Open`) · `400` per-field errors · `401` |
| `PATCH /api/requests/:id/status` `{status, note}` | maintenance | `200` updated record · `400` skip/backwards/no note · `401` · `403` · `404` |

Send the token as `Authorization: Bearer <token>`.

### Validation rules (server/validation.js)
- title required, 5–100 characters
- building, category, priority must be one of the allowed values
- description at most 500 characters; at least 20 when priority is `Urgent`
- status moves forward one step only: `Open -> In Progress -> Resolved`; a note is required

## Capturing evidence for the report

Ready-made evidence for all three journeys (screenshots at phone and desktop width, HTTP
requests/responses, database rows, restart proof) is in [`docs/evidence/`](docs/evidence/README.md).
To capture it again yourself, follow the steps below.

Start fresh with `npm run reset` and `npm start`. The curl examples use Git Bash. To view the
database rows, run `npm run db -- "<SELECT ...>"` in a second terminal (or use the `sqlite3` CLI or
*DB Browser for SQLite* on `data/fixtrack.db`).

```bash
B=http://localhost:3000
login() { curl -s -H "Content-Type: application/json" -d "{\"username\":\"$1\",\"password\":\"demo1234\"}" $B/api/auth/login \
  | node -pe "JSON.parse(require('fs').readFileSync(0)).token"; }
S=$(login student1); M=$(login maint1)
```

### J1 Browse / discover
1. Screenshot `index.html?status=Open&building=B2` (wide window, then narrow phone width).
2. Same filter via the API: `curl -i "$B/api/requests?status=open&building=B2"`. Show that `count`
   and the items match the cards on screen, in the same order.
3. Click a card → screenshot the detail page; `curl -i $B/api/requests/6`.
4. DB row: `npm run db -- "SELECT * FROM requests WHERE id = 6"`

### J2 Create / submit
1. Logged in as `student1`, open *Report an issue*; choose priority `Urgent` with a short
   description and submit → screenshot the server's error shown under the description field.
2. Invalid via API (shows server-side validation without the browser):
   `curl -i -H "Content-Type: application/json" -H "Authorization: Bearer $S" -d '{"title":"Hi","building":"X","priority":"Urgent"}' $B/api/requests` → `400` with per-field errors.
3. Submit a valid request in the UI → screenshot the detail page ("Your request was submitted").
   Or via API: `curl -i ... -d '{"title":"Door lock broken","building":"B2","category":"Other","priority":"Urgent","description":"Main entrance door lock is jammed."}' $B/api/requests` → `201 Created`.
4. DB row: `npm run db -- "SELECT * FROM requests ORDER BY id DESC LIMIT 1"` (status is `Open`).
5. Restart proof: stop the server (Ctrl+C), `npm start` again, `curl $B/api/requests/<new id>` and
   reload the page → the record is still there.

### J3 Review / update
1. As `student1` (requester): `curl -i -X PATCH -H "Content-Type: application/json" -H "Authorization: Bearer $S" -d '{"status":"In Progress","note":"x"}' $B/api/requests/3/status` → `403`.
2. As `maint1`, skip a step: `-d '{"status":"Resolved","note":"done"}'` → `400`.
3. As `maint1`, valid step: `-d '{"status":"In Progress","note":"Technician assigned."}'` → `200`.
   In the UI: log in as `maint1`, open the request, add a note and click *Mark as In Progress*.
4. Going backwards: `-d '{"status":"Open","note":"reopen"}'` → `400`.
5. Screenshot the detail view (history shows the note) and the list (new status + "Latest note").
6. DB rows: `npm run db -- "SELECT id, status, updated_at FROM requests WHERE id = 3" "SELECT * FROM status_updates WHERE request_id = 3"`

## Note on OneDrive
If the project folder is synced by OneDrive, pause syncing while the server runs (or move the
project outside OneDrive). Sync can lock `data/fixtrack.db` and cause "database is locked" errors.
