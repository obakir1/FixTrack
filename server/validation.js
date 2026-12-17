// Single source of truth for allowed values and validation rules.
// Every route that accepts input uses these functions. Nothing from the client is trusted;
// browser validation in the front end is only a convenience.

export const BUILDINGS = Object.freeze(['B1', 'B2', 'B3', 'B4', 'B5', 'B6']);
export const CATEGORIES = Object.freeze(['Electrical', 'Plumbing', 'AC', 'IT/Projector', 'Furniture', 'Other']);
export const PRIORITIES = Object.freeze(['Low', 'Medium', 'High', 'Urgent']);
export const STATUSES = Object.freeze(['Open', 'In Progress', 'Resolved']); // order = allowed flow
export const ROLES = Object.freeze(['requester', 'maintenance']);

export const LIMITS = Object.freeze({
  titleMin: 5,
  titleMax: 100,
  descriptionMax: 500,
  urgentDescriptionMin: 20,
  noteMax: 500,
  searchMax: 100,
});

// Count characters (code points), so an emoji counts as one character.
const charCount = (s) => [...s].length;
const isPlainObject = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const oneOf = (list) => `must be one of: ${list.join(', ')}`;

// Reads an optional text field. Missing -> ''. Wrong type -> records an error and returns null.
function readText(input, key, label, errors) {
  const value = input[key];
  if (value === undefined || value === null) return '';
  if (typeof value !== 'string') {
    errors[key] = `${label} must be text`;
    return null;
  }
  return value.trim();
}

function checkChoice(value, list, key, label, errors) {
  if (errors[key]) return;
  if (!value) errors[key] = `${label} is required`;
  else if (!list.includes(value)) errors[key] = `${label} ${oneOf(list)}`;
}

/** J2: validate the body of POST /api/requests. */
export function validateNewRequest(body) {
  const input = isPlainObject(body) ? body : {};
  const errors = {};

  const title = readText(input, 'title', 'Title', errors);
  const building = readText(input, 'building', 'Building', errors);
  const category = readText(input, 'category', 'Category', errors);
  const priority = readText(input, 'priority', 'Priority', errors);
  const description = readText(input, 'description', 'Description', errors);

  if (!errors.title) {
    const n = charCount(title);
    if (n === 0) errors.title = 'Title is required';
    else if (n < LIMITS.titleMin || n > LIMITS.titleMax) {
      errors.title = `Title must be ${LIMITS.titleMin}-${LIMITS.titleMax} characters`;
    }
  }

  checkChoice(building, BUILDINGS, 'building', 'Building', errors);
  checkChoice(category, CATEGORIES, 'category', 'Category', errors);
  checkChoice(priority, PRIORITIES, 'priority', 'Priority', errors);

  if (!errors.description) {
    const n = charCount(description);
    if (n > LIMITS.descriptionMax) {
      errors.description = `Description must be at most ${LIMITS.descriptionMax} characters`;
    } else if (priority === 'Urgent' && n < LIMITS.urgentDescriptionMin) {
      errors.description = `Urgent requests need a description of at least ${LIMITS.urgentDescriptionMin} characters`;
    }
  }

  return {
    valid: Object.keys(errors).length === 0,
    errors,
    value: { title, building, category, priority, description },
  };
}

/** J1: validate the query string of GET /api/requests. Empty values mean "no filter". */
export function validateFilters(query) {
  const input = isPlainObject(query) ? query : {};
  const errors = {};
  const filters = { q: null, status: null, building: null, category: null, priority: null };

  if (input.q !== undefined && input.q !== '') {
    if (typeof input.q !== 'string') errors.q = 'Search must be a single value';
    else if (charCount(input.q) > LIMITS.searchMax) errors.q = `Search must be at most ${LIMITS.searchMax} characters`;
    else filters.q = input.q.trim() || null;
  }

  const choices = [
    ['status', 'Status', STATUSES],
    ['building', 'Building', BUILDINGS],
    ['category', 'Category', CATEGORIES],
    ['priority', 'Priority', PRIORITIES],
  ];
  // Filter values ignore letter case (?status=open works like ?status=Open); the stored,
  // correctly-cased value is what goes into the query.
  for (const [key, label, list] of choices) {
    const value = input[key];
    if (value === undefined || value === '') continue;
    const match = typeof value === 'string'
      ? list.find((allowed) => allowed.toLowerCase() === value.trim().toLowerCase())
      : undefined;
    if (!match) errors[key] = `${label} ${oneOf(list)}`;
    else filters[key] = match;
  }

  return { valid: Object.keys(errors).length === 0, errors, filters };
}

/** The only status a request may move to next, or null if it is already final. */
export function nextStatus(current) {
  const i = STATUSES.indexOf(current);
  return i >= 0 && i < STATUSES.length - 1 ? STATUSES[i + 1] : null;
}

/** J3: validate the body of PATCH /api/requests/:id/status against the current status. */
export function validateStatusUpdate(currentStatus, body) {
  const input = isPlainObject(body) ? body : {};
  const errors = {};

  const status = readText(input, 'status', 'Status', errors);
  const note = readText(input, 'note', 'Note', errors);

  if (!errors.status) {
    const allowed = nextStatus(currentStatus);
    if (!status) errors.status = 'Status is required';
    else if (!STATUSES.includes(status)) errors.status = `Status ${oneOf(STATUSES)}`;
    else if (!allowed) errors.status = `Request is already ${currentStatus} and cannot change status`;
    else if (status !== allowed) {
      errors.status = `Status can only move forward one step: ${currentStatus} -> ${allowed}`;
    }
  }

  if (!errors.note) {
    const n = charCount(note);
    if (n === 0) errors.note = 'Note is required';
    else if (n > LIMITS.noteMax) errors.note = `Note must be at most ${LIMITS.noteMax} characters`;
  }

  return { valid: Object.keys(errors).length === 0, errors, value: { status, note } };
}

/** Route ids: positive integers only. Returns the number, or null if the id is not valid. */
export function parseId(raw) {
  return typeof raw === 'string' && /^[1-9]\d{0,14}$/.test(raw) ? Number(raw) : null;
}
