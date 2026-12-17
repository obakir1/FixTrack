// Unit tests for server/validation.js: every rule at its exact boundary.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  validateNewRequest, validateFilters, validateStatusUpdate, nextStatus, parseId,
} from '../server/validation.js';

const valid = { title: 'Broken window', building: 'B1', category: 'Other', priority: 'Low', description: '' };
const errorsFor = (overrides) => validateNewRequest({ ...valid, ...overrides }).errors;

test('a valid request passes and values are trimmed', () => {
  const result = validateNewRequest({ ...valid, title: '  Broken window  ' });
  assert.equal(result.valid, true);
  assert.equal(result.value.title, 'Broken window');
});

test('title: required, 5-100 characters', () => {
  assert.equal(errorsFor({ title: '' }).title, 'Title is required');
  assert.equal(errorsFor({ title: '    ' }).title, 'Title is required');
  assert.ok(errorsFor({ title: 'abcd' }).title);
  assert.equal(errorsFor({ title: 'abcde' }).title, undefined);
  assert.equal(errorsFor({ title: 'a'.repeat(100) }).title, undefined);
  assert.ok(errorsFor({ title: 'a'.repeat(101) }).title);
  assert.equal(errorsFor({ title: 12345 }).title, 'Title must be text');
});

test('building, category, priority must be allowed values', () => {
  const errors = errorsFor({ building: 'Z9', category: 'Roof', priority: 'Critical' });
  assert.ok(errors.building && errors.category && errors.priority);
  assert.ok(errorsFor({ building: 'b1' }).building, 'values are case-sensitive');
  assert.equal(errorsFor({ building: undefined }).building, 'Building is required');
});

test('description: at most 500 characters', () => {
  assert.equal(errorsFor({ description: 'd'.repeat(500) }).description, undefined);
  assert.ok(errorsFor({ description: 'd'.repeat(501) }).description);
});

test('Urgent needs a description of at least 20 characters', () => {
  assert.ok(errorsFor({ priority: 'Urgent', description: '' }).description);
  assert.ok(errorsFor({ priority: 'Urgent', description: 'x'.repeat(19) }).description);
  assert.equal(errorsFor({ priority: 'Urgent', description: 'x'.repeat(20) }).description, undefined);
  assert.equal(errorsFor({ priority: 'High', description: '' }).description, undefined);
});

test('non-object bodies are rejected, not crashed on', () => {
  for (const body of [null, undefined, 'text', 42, []]) {
    assert.equal(validateNewRequest(body).valid, false);
  }
});

test('filters: empty means no filter, unknown values are errors', () => {
  assert.deepEqual(validateFilters({}).filters, { q: null, status: null, building: null, category: null, priority: null });
  assert.equal(validateFilters({ status: '' }).valid, true);
  assert.equal(validateFilters({ status: 'In Progress', building: 'B2' }).valid, true);
  assert.ok(validateFilters({ status: 'Closed' }).errors.status);
  assert.equal(validateFilters({ status: 'open', building: 'b2' }).filters.status, 'Open', 'case-insensitive');
  assert.equal(validateFilters({ status: 'in progress' }).filters.status, 'In Progress');
  assert.equal(validateFilters({ building: 'b2' }).filters.building, 'B2');
  assert.ok(validateFilters({ building: ['B1', 'B2'] }).errors.building, 'repeated parameter');
  assert.ok(validateFilters({ q: 'x'.repeat(101) }).errors.q);
});

test('status flow: forward one step only', () => {
  assert.equal(nextStatus('Open'), 'In Progress');
  assert.equal(nextStatus('In Progress'), 'Resolved');
  assert.equal(nextStatus('Resolved'), null);

  const check = (current, status, note = 'note') => validateStatusUpdate(current, { status, note });
  assert.equal(check('Open', 'In Progress').valid, true);
  assert.equal(check('In Progress', 'Resolved').valid, true);
  assert.ok(check('Open', 'Resolved').errors.status, 'skip');
  assert.ok(check('In Progress', 'Open').errors.status, 'backwards');
  assert.ok(check('Resolved', 'Open').errors.status, 'reopen');
  assert.ok(check('Resolved', 'Resolved').errors.status, 'already final');
  assert.ok(check('Open', 'Open').errors.status, 'same status');
  assert.ok(check('Open', 'Done').errors.status, 'unknown status');
});

test('status update: note required, at most 500 characters', () => {
  assert.equal(validateStatusUpdate('Open', { status: 'In Progress' }).errors.note, 'Note is required');
  assert.ok(validateStatusUpdate('Open', { status: 'In Progress', note: '   ' }).errors.note);
  assert.ok(validateStatusUpdate('Open', { status: 'In Progress', note: 'n'.repeat(501) }).errors.note);
});

test('parseId accepts positive integers only', () => {
  assert.equal(parseId('7'), 7);
  for (const bad of ['0', '-1', '1.5', 'abc', '01', '', '1e3', undefined]) assert.equal(parseId(bad), null, bad);
});
