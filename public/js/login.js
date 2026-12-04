import { api, setSession } from './api.js';
import { renderNav, showErrors, clearErrors } from './ui.js';

const form = document.getElementById('login-form');

// Only redirect to our own pages (e.g. "new.html" or "request.html?id=3").
function safeNext() {
  const next = new URLSearchParams(location.search).get('next');
  return next && /^[a-z]+\.html(\?[A-Za-z0-9=&%_.+-]*)?$/.test(next) ? next : 'index.html';
}

renderNav();

form.addEventListener('submit', async (e) => {
  e.preventDefault();
  clearErrors(form);
  const { ok, data } = await api('/api/auth/login', {
    method: 'POST',
    body: { username: form.elements.username.value, password: form.elements.password.value },
  });
  if (!ok) return showErrors(form, data?.errors);
  setSession(data.token, data.user);
  location.href = safeNext();
});
