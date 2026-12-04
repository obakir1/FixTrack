// J1: list with keyword search and filters. Renders exactly what GET /api/requests returns,
// in the same order. Filters are kept in the page URL so a filtered view can be shared or reloaded.
import { api } from './api.js';
import { el, badge, formatDate, fillSelect, getMeta, renderNav } from './ui.js';

const form = document.getElementById('filters');
const summary = document.getElementById('summary');
const results = document.getElementById('results');
const FILTERS = ['status', 'building', 'category', 'priority'];
const field = (name) => form.elements.namedItem(name);

let latestLoad = 0; // ignore responses that arrive after a newer search started

function currentParams() {
  const params = new URLSearchParams();
  const q = field('q').value.trim();
  if (q) params.set('q', q);
  for (const name of FILTERS) {
    if (field(name).value) params.set(name, field(name).value);
  }
  return params;
}

function card(r) {
  return el('li', { class: 'request-card' },
    el('a', { href: `request.html?id=${r.id}`, class: 'card-link' },
      el('div', { class: 'card-top' },
        el('span', { class: 'req-id' }, `#${r.id}`),
        badge('status', r.status),
        badge('priority', r.priority)),
      el('h2', { class: 'card-title' }, r.title),
      el('p', { class: 'meta' }, `${r.building} · ${r.category} · ${formatDate(r.created_at)}`),
      r.latest_note ? el('p', { class: 'latest-note' }, el('strong', {}, 'Latest note: '), r.latest_note) : null));
}

async function load() {
  const params = currentParams();
  const query = params.toString();
  history.replaceState(null, '', query ? `?${query}` : location.pathname);

  const thisLoad = ++latestLoad;
  summary.textContent = 'Loading…';
  const { ok, data } = await api(`/api/requests${query ? `?${query}` : ''}`);
  if (thisLoad !== latestLoad) return;

  if (!ok) {
    summary.textContent = Object.values(data?.errors || { e: 'Could not load requests.' }).join(' ');
    summary.classList.add('error');
    results.replaceChildren();
    return;
  }
  summary.classList.remove('error');
  summary.textContent = `${data.count} request${data.count === 1 ? '' : 's'} found`;
  results.replaceChildren(...data.requests.map(card));
  if (data.count === 0) results.append(el('li', { class: 'empty' }, 'No requests match these filters.'));
}

async function init() {
  renderNav();
  try {
    const meta = await getMeta();
    fillSelect(field('status'), meta.statuses, 'All statuses');
    fillSelect(field('building'), meta.buildings, 'All buildings');
    fillSelect(field('category'), meta.categories, 'All categories');
    fillSelect(field('priority'), meta.priorities, 'All priorities');
  } catch (err) {
    summary.textContent = err.message;
    return;
  }

  // Restore filters from the page URL.
  const params = new URLSearchParams(location.search);
  field('q').value = params.get('q') || '';
  for (const name of FILTERS) field(name).value = params.get(name) || '';

  let timer;
  field('q').addEventListener('input', () => {
    clearTimeout(timer);
    timer = setTimeout(load, 300);
  });
  form.addEventListener('change', (e) => {
    if (e.target.name !== 'q') load();
  });
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    clearTimeout(timer);
    load();
  });
  document.getElementById('clear').addEventListener('click', () => {
    form.reset();
    load();
  });

  load();
}

init();
