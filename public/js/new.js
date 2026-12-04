// J2: "Report an issue" form. Browser validation is only a convenience; the server's
// 400 response is the real check, and each message is shown next to its field.
import { api, getUser, clearSession } from './api.js';
import { el, fillSelect, getMeta, renderNav, showErrors, clearErrors } from './ui.js';

const form = document.getElementById('new-form');
const gate = document.getElementById('login-needed');
const field = (name) => form.elements.namedItem(name);

function goToLogin() {
  location.href = 'login.html?next=new.html';
}

function updateCounter(name, max) {
  const n = [...field(name).value].length;
  document.getElementById(`count-${name}`).textContent = `${n}/${max}`;
}

async function init() {
  renderNav();
  if (!getUser()) {
    gate.hidden = false;
    form.hidden = true;
    return;
  }

  let meta;
  try {
    meta = await getMeta();
  } catch (err) {
    document.getElementById('form-error').textContent = err.message;
    return;
  }
  const { limits } = meta;
  fillSelect(field('building'), meta.buildings, 'Choose a building');
  fillSelect(field('category'), meta.categories, 'Choose a category');
  fillSelect(field('priority'), meta.priorities, 'Choose a priority');
  field('title').minLength = limits.titleMin;
  field('title').maxLength = limits.titleMax;
  field('description').maxLength = limits.descriptionMax;

  const urgentHint = document.getElementById('urgent-hint');
  urgentHint.textContent = `Urgent requests need a description of at least ${limits.urgentDescriptionMin} characters.`;
  field('priority').addEventListener('change', () => {
    urgentHint.hidden = field('priority').value !== 'Urgent';
  });
  field('title').addEventListener('input', () => updateCounter('title', limits.titleMax));
  field('description').addEventListener('input', () => updateCounter('description', limits.descriptionMax));
  updateCounter('title', limits.titleMax);
  updateCounter('description', limits.descriptionMax);

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    clearErrors(form);
    const body = Object.fromEntries(new FormData(form));
    const button = form.querySelector('button[type="submit"]');
    button.disabled = true;
    const { ok, status, data } = await api('/api/requests', { method: 'POST', body });
    button.disabled = false;

    if (status === 201) {
      location.href = `request.html?id=${data.id}&created=1`;
    } else if (status === 401) {
      clearSession();
      goToLogin();
    } else if (!ok) {
      showErrors(form, data?.errors);
    }
  });
}

init();
