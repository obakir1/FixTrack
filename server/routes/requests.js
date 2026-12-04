// J1 browse, J2 create, J3 status update. All SQL is fixed text with ? / @name parameters.
import { Router } from 'express';
import { db } from '../db.js';
import { requireLogin, requireRole } from '../auth.js';
import { validateFilters, validateNewRequest, validateStatusUpdate, parseId } from '../validation.js';

const router = Router();

// Columns returned for every request, in the list and in the detail view.
const SELECT_REQUEST = `
  SELECT r.id, r.title, r.building, r.category, r.priority, r.description, r.status,
         u.display_name AS created_by, r.created_at, r.updated_at,
         (SELECT s.note FROM status_updates s
           WHERE s.request_id = r.id ORDER BY s.id DESC LIMIT 1) AS latest_note
  FROM requests r
  JOIN users u ON u.id = r.created_by`;

// Each filter is skipped when its parameter is NULL, so one fixed query covers every combination.
const listRequests = db.prepare(`${SELECT_REQUEST}
  WHERE (@status   IS NULL OR r.status   = @status)
    AND (@building IS NULL OR r.building = @building)
    AND (@category IS NULL OR r.category = @category)
    AND (@priority IS NULL OR r.priority = @priority)
    AND (@like IS NULL
         OR r.title LIKE @like ESCAPE '\\'
         OR r.description LIKE @like ESCAPE '\\')
  ORDER BY r.created_at DESC, r.id DESC`);

const getRequest = db.prepare(`${SELECT_REQUEST} WHERE r.id = ?`);

const getHistory = db.prepare(`
  SELECT s.id, s.from_status, s.to_status, s.note, u.display_name AS updated_by, s.created_at
  FROM status_updates s
  JOIN users u ON u.id = s.updated_by
  WHERE s.request_id = ?
  ORDER BY s.id ASC`);

const insertRequest = db.prepare(`
  INSERT INTO requests (title, building, category, priority, description, status, created_by, created_at, updated_at)
  VALUES (@title, @building, @category, @priority, @description, 'Open', @created_by, @now, @now)`);

// "AND status = @from" makes the update a no-op if someone else changed the status first.
const updateStatus = db.prepare(`
  UPDATE requests SET status = @to, updated_at = @now
  WHERE id = @id AND status = @from`);

const insertStatusUpdate = db.prepare(`
  INSERT INTO status_updates (request_id, from_status, to_status, note, updated_by, created_at)
  VALUES (@id, @from, @to, @note, @user_id, @now)`);

// Update and history row are saved together or not at all.
const applyStatusChange = db.transaction((change) => {
  const result = updateStatus.run(change);
  if (result.changes !== 1) return false;
  insertStatusUpdate.run(change);
  return true;
});

function requestWithHistory(id) {
  const request = getRequest.get(id);
  return request ? { ...request, history: getHistory.all(id) } : null;
}

const escapeLike = (s) => s.replace(/[\\%_]/g, '\\$&');
const notFound = (res) => res.status(404).json({ errors: { id: 'Request not found' } });

// J1: GET /api/requests?q=&status=&building=&category=&priority=
router.get('/', (req, res) => {
  const { valid, errors, filters } = validateFilters(req.query);
  if (!valid) return res.status(400).json({ errors });

  const requests = listRequests.all({
    status: filters.status,
    building: filters.building,
    category: filters.category,
    priority: filters.priority,
    like: filters.q ? `%${escapeLike(filters.q)}%` : null,
  });
  res.json({ count: requests.length, requests });
});

// J1: GET /api/requests/:id
router.get('/:id', (req, res) => {
  const id = parseId(req.params.id);
  const request = id && requestWithHistory(id);
  if (!request) return notFound(res);
  res.json(request);
});

// J2: POST /api/requests (any logged-in user)
router.post('/', requireLogin, (req, res) => {
  const { valid, errors, value } = validateNewRequest(req.body);
  if (!valid) return res.status(400).json({ errors });

  const { lastInsertRowid } = insertRequest.run({
    ...value,
    created_by: req.user.id,
    now: new Date().toISOString(),
  });
  const id = Number(lastInsertRowid);
  res.status(201).location(`/api/requests/${id}`).json(requestWithHistory(id));
});

// J3: PATCH /api/requests/:id/status (maintenance only; checked before anything else)
router.patch('/:id/status', requireRole('maintenance'), (req, res) => {
  const id = parseId(req.params.id);
  const current = id && getRequest.get(id);
  if (!current) return notFound(res);

  const { valid, errors, value } = validateStatusUpdate(current.status, req.body);
  if (!valid) return res.status(400).json({ errors });

  const saved = applyStatusChange({
    id,
    from: current.status,
    to: value.status,
    note: value.note,
    user_id: req.user.id,
    now: new Date().toISOString(),
  });
  if (!saved) {
    return res.status(400).json({
      errors: { status: 'This request was just updated by someone else. Reload and try again.' },
    });
  }
  res.json(requestWithHistory(id));
});

export default router;
