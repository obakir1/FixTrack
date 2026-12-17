// J1 detail view + J3 status update form (shown to maintenance users only;
// the server enforces the role and the one-step rule regardless).
import { api, getUser } from './api.js';
import { el, badge, formatDate, getMeta, renderNav, showErrors, clearErrors } from './ui.js';

const root = document.getElementById('detail');
const flash = document.getElementById('flash');
const params = new URLSearchParams(location.search);
const id = params.get('id');
let statuses = [];

function showFlash(message, kind = 'success', ...extra) {
  flash.replaceChildren(message, ...extra);
  flash.className = `notice ${kind}`;
  flash.hidden = !message;
}

function nextStatus(current) {
  const i = statuses.indexOf(current);
  return i >= 0 && i < statuses.length - 1 ? statuses[i + 1] : null;
}

function historyList(history) {
  if (!history.length) return el('p', { class: 'muted' }, 'No status updates yet.');
  return el('ol', { class: 'history' }, history.map((h) =>
    el('li', {},
      el('div', { class: 'history-head' },
        badge('status', h.from_status), ' → ', badge('status', h.to_status)),
      el('p', { class: 'history-note' }, h.note),
      el('p', { class: 'meta' }, `${h.updated_by} · ${formatDate(h.created_at)}`))));
}

function statusForm(request) {
  const next = nextStatus(request.status);
  if (!next) return el('p', { class: 'muted' }, 'This request is resolved. No further status changes.');

  const form = el('form', { id: 'status-form', class: 'card form', novalidate: true },
    el('h2', {}, 'Update status'),
    el('p', {}, 'Move from ', badge('status', request.status), ' to ', badge('status', next)),
    el('input', { type: 'hidden', name: 'status', value: next }),
    el('div', { class: 'field' },
      el('label', { for: 'note' }, 'Note ', el('span', { class: 'required' }, '(required)')),
      el('textarea', { id: 'note', name: 'note', rows: 3, maxlength: 500, required: true,
        'aria-describedby': 'error-note' }),
      el('p', { id: 'error-note', class: 'field-error', 'aria-live': 'polite' })),
    el('p', { id: 'error-status', class: 'field-error', 'aria-live': 'polite' }),
    el('p', { id: 'form-error', class: 'field-error', 'aria-live': 'polite' }),
    el('button', { type: 'submit' }, `Mark as ${next}`));

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    clearErrors(form);
    const button = form.querySelector('button');
    button.disabled = true;
    const { ok, status, data } = await api(`/api/requests/${encodeURIComponent(id)}/status`, {
      method: 'PATCH',
      body: { status: form.elements.status.value, note: form.elements.note.value },
    });
    button.disabled = false;
    if (ok) {
      render(data);
      showFlash(`Status changed to ${data.status}.`);
    } else if (status === 401) {
      location.href = `login.html?next=${encodeURIComponent(`request.html?id=${id}`)}`;
    } else {
      showErrors(form, data?.errors);
    }
  });
  return form;
}

function render(r) {
  document.title = `#${r.id} ${r.title} – FixTrack`;
  const user = getUser();
  const sections = [
    el('div', { class: 'card' },
      el('div', { class: 'card-top' },
        el('span', { class: 'req-id' }, `#${r.id}`),
        badge('status', r.status),
        badge('priority', r.priority)),
      el('h1', {}, r.title),
      el('dl', { class: 'facts' },
        el('dt', {}, 'Building'), el('dd', {}, r.building),
        el('dt', {}, 'Category'), el('dd', {}, r.category),
        el('dt', {}, 'Priority'), el('dd', {}, r.priority),
        el('dt', {}, 'Status'), el('dd', {}, r.status),
        el('dt', {}, 'Reported by'), el('dd', {}, r.created_by),
        el('dt', {}, 'Reported'), el('dd', {}, formatDate(r.created_at)),
        el('dt', {}, 'Last updated'), el('dd', {}, formatDate(r.updated_at))),
      el('h2', {}, 'Description'),
      el('p', { class: 'description' }, r.description || el('span', { class: 'muted' }, 'No description.'))),
    el('section', { class: 'card' }, el('h2', {}, 'Status history'), historyList(r.history)),
  ];
  if (user?.role === 'maintenance') sections.push(statusForm(r));
  root.replaceChildren(...sections);
}

async function init() {
  renderNav();
  if (params.get('created')) {
    showFlash('Your request was submitted with status Open. ', 'success',
      el('a', { href: 'index.html' }, 'See it in the request list'));
  }
  if (!id) {
    root.replaceChildren(el('p', { class: 'notice error' }, 'No request selected.'));
    return;
  }
  const [meta, { ok, status, data }] = await Promise.all([
    getMeta().catch(() => ({ statuses: [] })),
    api(`/api/requests/${encodeURIComponent(id)}`),
  ]);
  statuses = meta.statuses;
  if (!ok) {
    root.replaceChildren(el('p', { class: 'notice error' },
      status === 404 ? 'Request not found.' : 'Could not load this request.'));
    return;
  }
  render(data);
}

init();
