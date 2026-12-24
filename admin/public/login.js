const form = document.getElementById('login-form');
const password = document.getElementById('password');
const error = document.getElementById('login-error');
const button = form.querySelector('[type=submit]');

document.getElementById('show-password').addEventListener('click', event => {
  const visible = password.type === 'password';
  password.type = visible ? 'text' : 'password';
  event.currentTarget.textContent = visible ? 'Hide' : 'Show';
  event.currentTarget.setAttribute('aria-pressed', String(visible));
});

form.addEventListener('submit', async event => {
  event.preventDefault();
  if (button.disabled) return;
  button.disabled = true; button.textContent = 'Signing in…'; error.hidden = true;
  try {
    const response = await fetch('/api/login', {
      method: 'POST', credentials: 'same-origin', cache: 'no-store',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: document.getElementById('email').value, password: password.value }),
    });
    password.value = '';
    const result = await response.json();
    if (!response.ok) throw new Error(result.error || 'Sign-in could not be completed. Try again.');
    window.location.replace('/');
  } catch (failure) {
    password.value = '';
    error.textContent = failure.message === 'Failed to fetch' ? 'Could not connect. Check your connection and try again.' : failure.message;
    error.hidden = false; password.focus();
    button.disabled = false; button.textContent = 'Sign in ↗';
  }
});
