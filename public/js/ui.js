// Shared UI helpers. Everything user-provided is inserted as text (never innerHTML).
import { api, getUser, clearSession } from './api.js';

/** el('a', { href: '#', class: 'x' }, 'text', childNode) */
export function el(tag, props = {}, ...children) {
  const node = document.createElement(tag);
  for (const [key, value] of Object.entries(props)) {
    if (value === null || value === undefined || value === false) continue;
    if (key === 'class') node.className = value;
    else if (key.startsWith('on')) node.addEventListener(key.slice(2), value);
    else node.setAttribute(key, value === true ? '' : value);
  }
  for (const child of children.flat()) {
    if (child === null || child === undefined || child === false) continue;
    node.append(child instanceof Node ? child : String(child));
  }
  return node;
}

const slug = (s) => String(s).toLowerCase().replace(/[^a-z0-9]+/g, '-');

export function badge(kind, value) {
  return el('span', { class: `badge ${kind}-${slug(value)}` }, value);
}

export function formatDate(iso) {
  return new Date(iso).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' });
}

export function fillSelect(select, values, firstLabel) {
  select.replaceChildren(el('option', { value: '' }, firstLabel), ...values.map((v) => el('option', { value: v }, v)));
}

export function getMeta() {
  return api('/api/meta').then((r) => (r.ok ? r.data : Promise.reject(new Error('Could not load form options'))));
}

/** Shows each { field: message } next to its field (#error-<field>); others go to #form-error. */
export function showErrors(form, errors) {
  clearErrors(form);
  const general = [];
  for (const [field, message] of Object.entries(errors || {})) {
    const slot = form.querySelector(`#error-${field}`);
    const input = form.elements.namedItem(field);
    if (slot) slot.textContent = message;
    else general.push(message);
    if (input && input.setAttribute) input.setAttribute('aria-invalid', 'true');
  }
  const box = form.querySelector('#form-error');
  if (box) box.textContent = general.join(' ');
  const firstInvalid = form.querySelector('[aria-invalid="true"]');
  if (firstInvalid) firstInvalid.focus();
}

export function clearErrors(form) {
  form.querySelectorAll('.field-error, #form-error').forEach((n) => (n.textContent = ''));
  form.querySelectorAll('[aria-invalid]').forEach((n) => n.removeAttribute('aria-invalid'));
}

/** Header navigation with login state. */
export function renderNav() {
  const nav = document.getElementById('nav');
  if (!nav) return;
  const user = getUser();
  const here = location.pathname.split('/').pop() || 'index.html';
  const link = (href, text) => el('a', { href, 'aria-current': here === href ? 'page' : null }, text);

  const items = [link('index.html', 'Requests'), link('new.html', 'Report an issue')];
  if (user) {
    items.push(
      el('span', { class: 'nav-user' }, `${user.display_name} (${user.role})`),
      el('button', { type: 'button', class: 'link-button', onclick: logout }, 'Log out')
    );
  } else {
    const next = encodeURIComponent(here + location.search);
    items.push(link(`login.html?next=${next}`, 'Log in'));
  }
  nav.replaceChildren(...items);
}

async function logout() {
  await api('/api/auth/logout', { method: 'POST' });
  clearSession();
  location.href = 'index.html';
}
