# Evidence for the three user journeys

Captured from the running app (`npm start`) on a freshly reset database (`npm run reset`).
Screenshots come in two widths: **wide** = 1280 px desktop, **narrow** = 390 px phone.
`.txt` files are the exact HTTP requests (`curl -i`) and responses, and database rows read with
`npm run db`. In the curl commands, `$S` is the login token of `student1` (requester) and `$M`
the token of `maint1` (maintenance).

Each section below follows the "Planned evidence" list in the proposal.

## J1 Browse or discover

| Planned evidence | File(s) |
|---|---|
| UI before and after filtering, narrow and wide | `j1/wide-1-list-before-filter.png`, `j1/wide-2-list-after-filter.png`, `j1/narrow-1-list-before-filter.png`, `j1/narrow-2-list-after-filter.png` |
| `GET /api/requests?status=open&building=B2` and its JSON | `j1/01-get-filtered.txt` |
| Rendered list matches the response | `j1/05-rendered-list-matches-response.txt` (cards read from the page vs the API: same items, same order) |
| Detail view (click a card) | `j1/wide-3-detail.png`, `j1/narrow-3-detail.png`, `j1/02-get-detail.txt` |
| Keyword search | `j1/wide-4-keyword-search.png`, `j1/narrow-4-keyword-search.png` |
| Invalid filter value is rejected | `j1/03-get-invalid-filter.txt` (400) |
| Matching database rows | `j1/04-db-rows.txt` |

## J2 Create or submit

| Planned evidence | File(s) |
|---|---|
| The form | `j2/wide-1-empty-form.png`, `j2/narrow-1-empty-form.png`; must be logged in: `j2/wide-0-login-required.png` |
| Invalid input: server errors shown next to each field | `j2/wide-2-server-errors.png`, `j2/narrow-2-server-errors.png` (browser checks were switched off for these shots, so the messages come from the server) |
| `POST /api/requests` invalid -> 400 (and 401 when not logged in) | `j2/01-post-invalid-400.txt` |
| Rejected input is not saved | `j2/02-db-after-invalid.txt` (still the 8 sample requests) |
| Valid input -> 201 Created | `j2/03-post-valid-201.txt` |
| Confirmation and the new request in the list | `j2/wide-3-created-confirmation.png`, `j2/wide-4-new-request-in-list.png` |
| Database query showing the saved row (status `Open`) | `j2/04-db-row.txt` |
| Record survives a server restart | `j2/05-restart-proof.txt` (GET before, server stopped, connection refused, server started, same GET after, DB row), `j2/wide-5-after-restart.png` |

## J3 Review or update

Request #3 "AC too loud in lab" starts as `Open`.

| Planned evidence | File(s) |
|---|---|
| `GET /api/requests/3` before the update | `j3/01-get-before.txt`, `j3/02-db-before.txt` |
| Requester attempt -> 403 (not logged in -> 401) | `j3/03-patch-requester-403.txt` |
| Requester does not see the update form | `j3/wide-1-requester-view-no-form.png`, `j3/narrow-1-requester-view-no-form.png` |
| Invalid jump (Open -> Resolved) and missing note -> 400 | `j3/04-patch-invalid-400.txt` |
| Rejected updates change nothing | `j3/05-db-after-rejected.txt` |
| Maintenance staff update in the UI -> 200 | `j3/wide-2-maintenance-form.png`, `j3/narrow-2-maintenance-form.png`, `j3/wide-3-after-update-detail.png` |
| `PATCH /api/requests/3/status` -> 200 | `j3/06-patch-valid-200.txt` (In Progress -> Resolved) |
| Reopening a resolved request -> 400 | `j3/07-patch-backwards-400.txt` |
| Changed database rows | `j3/08-db-after.txt` (`requests` row and both `status_updates` rows) |
| Rendered result in the list and detail view | `j3/wide-4-after-update-list.png` (new status and latest note), `j3/narrow-3-resolved-detail.png` |

## Automated tests

`npm test` runs 44 tests (validation rules at their boundaries, and every J1/J2/J3 API case,
including a server restart). Paste its output into the report as extra evidence.
