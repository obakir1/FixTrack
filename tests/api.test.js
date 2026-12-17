// End-to-end API tests against the real server and a fresh SQLite file.
// Tests in this file run in order and share state (request created in J2 is updated in J3).
import { describe, test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { startServer, tempDbPath, client } from './helpers.js';

const { dbPath, cleanup } = tempDbPath();
let server;
const call = client(() => server.base);
const tokens = {};

async function login(username) {
  const res = await call('POST', '/api/auth/login', { body: { username, password: 'demo1234' } });
  assert.equal(res.status, 200);
  return res.body.token;
}

before(async () => {
  server = await startServer(dbPath);
  tokens.student = await login('student1');
  tokens.maint = await login('maint1');
});

after(async () => {
  await server?.stop();
  cleanup();
});

describe('auth', () => {
  test('wrong password -> 401, missing fields -> 400', async () => {
    const wrong = await call('POST', '/api/auth/login', { body: { username: 'student1', password: 'nope' } });
    assert.equal(wrong.status, 401);
    assert.ok(wrong.body.errors.auth);
    const unknown = await call('POST', '/api/auth/login', { body: { username: 'ghost', password: 'demo1234' } });
    assert.equal(unknown.status, 401);
    const missing = await call('POST', '/api/auth/login', { body: {} });
    assert.equal(missing.status, 400);
    assert.ok(missing.body.errors.username && missing.body.errors.password);
  });

  test('me returns the user without the password hash', async () => {
    const res = await call('GET', '/api/auth/me', { token: tokens.maint });
    assert.equal(res.status, 200);
    assert.equal(res.body.user.role, 'maintenance');
    assert.equal(res.body.user.password_hash, undefined);
  });

  test('logout invalidates the token', async () => {
    const token = await login('staff1');
    assert.equal((await call('POST', '/api/auth/logout', { token })).status, 204);
    assert.equal((await call('GET', '/api/auth/me', { token })).status, 401);
  });
});

describe('J1 browse / discover', () => {
  test('list returns all seeded requests, newest first, count matches', async () => {
    const res = await call('GET', '/api/requests');
    assert.equal(res.status, 200);
    assert.equal(res.body.count, res.body.requests.length);
    assert.equal(res.body.count, 5);
    const dates = res.body.requests.map((r) => r.created_at);
    assert.deepEqual(dates, [...dates].sort().reverse());
  });

  test('each filter returns only matching requests', async () => {
    for (const [key, value] of [['status', 'Open'], ['building', 'B2'], ['category', 'Plumbing'], ['priority', 'Urgent']]) {
      const res = await call('GET', `/api/requests?${key}=${encodeURIComponent(value)}`);
      assert.equal(res.status, 200);
      assert.ok(res.body.count > 0, `${key}=${value} should match seed data`);
      assert.ok(res.body.requests.every((r) => r[key] === value), `${key}=${value}`);
    }
  });

  test('filters combine with AND', async () => {
    const res = await call('GET', '/api/requests?status=Open&building=B3');
    assert.equal(res.body.count, 1);
    assert.equal(res.body.requests[0].title, 'AC too loud in lab');
    const none = await call('GET', '/api/requests?status=Resolved&building=B3');
    assert.equal(none.body.count, 0);
  });

  test('keyword search matches title or description, case-insensitive', async () => {
    const byTitle = await call('GET', '/api/requests?q=LEAK');
    assert.deepEqual(byTitle.body.requests.map((r) => r.title), ['Water leak under sink']);
    const byDescription = await call('GET', '/api/requests?q=rattling');
    assert.deepEqual(byDescription.body.requests.map((r) => r.title), ['AC too loud in lab']);
  });

  test('% and _ in search are literal, not wildcards', async () => {
    assert.equal((await call('GET', '/api/requests?q=%25')).body.count, 0);
    assert.equal((await call('GET', '/api/requests?q=_')).body.count, 0);
  });

  test('SQL in the search box is just text', async () => {
    const res = await call('GET', `/api/requests?q=${encodeURIComponent("' OR 1=1 --")}`);
    assert.equal(res.status, 200);
    assert.equal(res.body.count, 0);
  });

  test('filter values ignore letter case (?status=open&building=B2)', async () => {
    const lower = await call('GET', '/api/requests?status=open&building=b4');
    const exact = await call('GET', '/api/requests?status=Open&building=B4');
    assert.equal(lower.status, 200);
    assert.ok(lower.body.count > 0);
    assert.deepEqual(lower.body, exact.body);
  });

  test('unknown filter values -> 400 with per-field errors', async () => {
    const res = await call('GET', '/api/requests?status=Closed&building=Z9');
    assert.equal(res.status, 400);
    assert.ok(res.body.errors.status && res.body.errors.building);
  });

  test('detail returns the request with its history', async () => {
    const res = await call('GET', '/api/requests/1');
    assert.equal(res.status, 200);
    assert.equal(res.body.status, 'Resolved');
    assert.deepEqual(res.body.history.map((h) => h.to_status), ['In Progress', 'Resolved']);
    assert.equal(res.body.latest_note, res.body.history.at(-1).note);
  });

  test('detail for a missing or invalid id -> 404', async () => {
    for (const id of ['999', 'abc', '0', '-1']) {
      const res = await call('GET', `/api/requests/${id}`);
      assert.equal(res.status, 404, id);
      assert.ok(res.body.errors.id);
    }
  });
});

describe('J2 create / submit', () => {
  const good = {
    title: 'Door lock broken',
    building: 'B2',
    category: 'Other',
    priority: 'Urgent',
    description: 'Main entrance door lock is jammed and will not close.',
  };

  test('not logged in -> 401', async () => {
    const res = await call('POST', '/api/requests', { body: good });
    assert.equal(res.status, 401);
  });

  test('empty body -> 400 with an error for every required field', async () => {
    const res = await call('POST', '/api/requests', { body: {}, token: tokens.student });
    assert.equal(res.status, 400);
    assert.deepEqual(Object.keys(res.body.errors).sort(), ['building', 'category', 'priority', 'title']);
  });

  test('invalid values -> 400 with per-field messages', async () => {
    const res = await call('POST', '/api/requests', {
      token: tokens.student,
      body: { title: 'Hi', building: 'X', category: 'Roof', priority: 'Urgent', description: 'short' },
    });
    assert.equal(res.status, 400);
    assert.equal(res.body.errors.title, 'Title must be 5-100 characters');
    assert.ok(res.body.errors.building && res.body.errors.category);
    assert.match(res.body.errors.description, /at least 20/);
  });

  test('invalid JSON -> 400 in the same error shape', async () => {
    const res = await call('POST', '/api/requests', { token: tokens.student, raw: '{"title":' });
    assert.equal(res.status, 400);
    assert.ok(res.body.errors.body);
  });

  test('rejected requests are not saved', async () => {
    const res = await call('GET', '/api/requests');
    assert.equal(res.body.count, 5);
  });

  let created;
  test('valid -> 201 with the new record, status Open, Location header', async () => {
    const res = await call('POST', '/api/requests', {
      token: tokens.student,
      body: { ...good, status: 'Resolved', created_by: 999, id: 1 }, // extra fields must be ignored
    });
    assert.equal(res.status, 201);
    created = res.body;
    assert.equal(created.status, 'Open');
    assert.equal(created.title, good.title);
    assert.equal(created.created_by, 'Student One');
    assert.deepEqual(created.history, []);
    assert.equal(res.headers.get('location'), `/api/requests/${created.id}`);
  });

  test('the new request appears in the list and in search', async () => {
    const list = await call('GET', '/api/requests');
    assert.equal(list.body.requests[0].id, created.id);
    const search = await call('GET', '/api/requests?q=door%20lock');
    assert.deepEqual(search.body.requests.map((r) => r.id), [created.id]);
  });

  test('the new request survives a server restart', async () => {
    await server.stop();
    server = await startServer(dbPath);
    const res = await call('GET', `/api/requests/${created.id}`);
    assert.equal(res.status, 200);
    assert.equal(res.body.title, good.title);
    assert.equal(res.body.status, 'Open');
    // sessions are in the database too, so logins survive the restart
    assert.equal((await call('GET', '/api/auth/me', { token: tokens.maint })).status, 200);
  });
});

describe('J3 review / update', () => {
  let id;
  before(async () => {
    const res = await call('GET', '/api/requests?q=door%20lock');
    id = res.body.requests[0].id;
  });
  const patch = (token, body) => call('PATCH', `/api/requests/${id}/status`, { token, body });

  test('not logged in -> 401', async () => {
    assert.equal((await patch(undefined, { status: 'In Progress', note: 'x' })).status, 401);
  });

  test('requester -> 403, even with a valid next status', async () => {
    const res = await patch(tokens.student, { status: 'In Progress', note: 'Trying anyway' });
    assert.equal(res.status, 403);
    assert.ok(res.body.errors.auth);
  });

  test('a forged or expired token -> 401', async () => {
    assert.equal((await patch('a'.repeat(64), { status: 'In Progress', note: 'x' })).status, 401);
  });

  test('missing request -> 404', async () => {
    const res = await call('PATCH', '/api/requests/999/status', {
      token: tokens.maint, body: { status: 'In Progress', note: 'x' },
    });
    assert.equal(res.status, 404);
  });

  test('skipping Open -> Resolved -> 400', async () => {
    const res = await patch(tokens.maint, { status: 'Resolved', note: 'Done' });
    assert.equal(res.status, 400);
    assert.ok(res.body.errors.status);
  });

  test('missing note -> 400', async () => {
    const res = await patch(tokens.maint, { status: 'In Progress' });
    assert.equal(res.status, 400);
    assert.equal(res.body.errors.note, 'Note is required');
  });

  test('rejected updates change nothing', async () => {
    const res = await call('GET', `/api/requests/${id}`);
    assert.equal(res.body.status, 'Open');
    assert.deepEqual(res.body.history, []);
  });

  test('Open -> In Progress -> 200 with the note in the history', async () => {
    const res = await patch(tokens.maint, { status: 'In Progress', note: 'Locksmith called.' });
    assert.equal(res.status, 200);
    assert.equal(res.body.status, 'In Progress');
    assert.equal(res.body.latest_note, 'Locksmith called.');
    assert.deepEqual(res.body.history.map((h) => [h.from_status, h.to_status, h.note, h.updated_by]),
      [['Open', 'In Progress', 'Locksmith called.', 'Maintenance One']]);
  });

  test('going backwards (In Progress -> Open) -> 400', async () => {
    assert.equal((await patch(tokens.maint, { status: 'Open', note: 'Reopen' })).status, 400);
  });

  test('In Progress -> Resolved -> 200', async () => {
    const res = await patch(tokens.maint, { status: 'Resolved', note: 'Lock replaced.' });
    assert.equal(res.status, 200);
    assert.equal(res.body.status, 'Resolved');
    assert.equal(res.body.history.length, 2);
  });

  test('reopening a resolved request -> 400', async () => {
    for (const status of ['Open', 'In Progress', 'Resolved']) {
      assert.equal((await patch(tokens.maint, { status, note: 'again' })).status, 400, status);
    }
  });

  test('the list shows the new status and latest note', async () => {
    const res = await call('GET', '/api/requests?status=Resolved');
    const row = res.body.requests.find((r) => r.id === id);
    assert.equal(row.status, 'Resolved');
    assert.equal(row.latest_note, 'Lock replaced.');
  });
});

test('unknown /api route -> 404 JSON', async () => {
  const res = await call('GET', '/api/nope');
  assert.equal(res.status, 404);
  assert.ok(res.body.errors);
});
