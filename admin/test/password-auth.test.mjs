import test, { before } from 'node:test';
import assert from 'node:assert/strict';
import { SignJWT, base64url } from 'jose';
import { createApp } from '../src/worker.mjs';
import { passwordConfig, verifyPasswordSession } from '../src/password-auth.mjs';

const origin = 'https://admin.example.invalid';
const email = 'owner@example.invalid';
const password = 'synthetic-test-password-do-not-use';
const encoder = new TextEncoder();
let verifier;
let assetPaths;
let limitKeys;
let env;

async function hash(value) {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const material = await crypto.subtle.importKey('raw', encoder.encode(value), 'PBKDF2', false, ['deriveBits']);
  const digest = await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations: 100000 }, material, 256);
  return `pbkdf2_sha256$100000$${base64url.encode(salt)}$${base64url.encode(new Uint8Array(digest))}`;
}
before(async () => {
  verifier = await hash(password);
  assetPaths = []; limitKeys = [];
  env = {
    AUTH_MODE: 'password', ADMIN_ORIGIN: origin, ADMIN_EMAIL: email,
    ADMIN_PASSWORD_HASH: verifier,
    SESSION_SIGNING_KEY: base64url.encode(crypto.getRandomValues(new Uint8Array(32))),
    LOGIN_RATE_LIMITER: { limit: async ({ key }) => { limitKeys.push(key); return { success: true }; } },
    ASSETS: { fetch: async request => { assetPaths.push(new URL(request.url).pathname); return new Response('asset'); } },
  };
});

function request(path = '/', { cookie, method = 'GET', data, headers = {}, host = origin } = {}) {
  return new Request(`${host}${path}`, {
    method,
    headers: { ...(cookie ? { Cookie: cookie } : {}), ...(data !== undefined ? { Origin: origin, 'Content-Type': 'application/json', 'CF-Connecting-IP': '192.0.2.1' } : {}), ...headers },
    ...(data !== undefined ? { body: typeof data === 'string' ? data : JSON.stringify(data) } : {}),
  });
}
async function signIn(bindings = env, options = {}) {
  const response = await createApp().fetch(request('/api/login', { method: 'POST', data: { email, password }, ...options }), bindings);
  return { response, cookie: response.headers.get('set-cookie')?.split(';')[0] };
}

test('password sign-in uses canonical HTTPS configuration and fails closed on missing secrets or limiter', async () => {
  for (const patch of [
    { ADMIN_ORIGIN: 'http://admin.example.invalid' }, { ADMIN_ORIGIN: `${origin}/` },
    { ADMIN_ORIGIN: `${origin}/path` }, { ADMIN_EMAIL: '' }, { ADMIN_PASSWORD_HASH: '' },
    { ADMIN_PASSWORD_HASH: verifier.replace('$100000$', '$1000$') },
    { SESSION_SIGNING_KEY: 'short' }, { LOGIN_RATE_LIMITER: undefined },
  ]) {
    assert.throws(() => passwordConfig({ ...env, ...patch }), error => error.status === 503);
    assert.equal((await createApp().fetch(request('/'), { ...env, ...patch })).status, 503);
  }
  assert.equal((await createApp().fetch(request('/'), { ...env, AUTH_MODE: 'unknown' })).status, 503);
});

test('public login assets are isolated; private assets and APIs require a session', async () => {
  const app = createApp();
  let response = await app.fetch(request('/'), env);
  assert.equal(response.status, 303); assert.equal(response.headers.get('location'), '/login');
  for (const path of ['/dashboard.js', '/dashboard.css', '/model.js', '/api/session', '/api/analytics', '/api/submissions']) {
    response = await app.fetch(request(path), env);
    assert.equal(response.status, 401, path);
    assert.equal(response.headers.get('cache-control'), 'private, no-store');
    assert.match(response.headers.get('content-security-policy'), /frame-ancestors 'none'/);
  }
  for (const path of ['/login', '/login.css', '/login.js', '/voiceflow-icon.svg']) assert.equal((await app.fetch(request(path), env)).status, 200);
  assert.ok(assetPaths.includes('/login.html'));
  assert.equal((await app.fetch(request('/api/login'), env)).status, 405);
  assert.equal((await app.fetch(request('/login.js', { method: 'POST' }), env)).status, 405);
});

test('correct credentials set a one-hour secure host cookie; wrong email/password disclose no details', async () => {
  for (const data of [{ email, password: 'wrong' }, { email: 'other@example.invalid', password }]) {
    const response = await createApp().fetch(request('/api/login', { method: 'POST', data }), env);
    assert.equal(response.status, 401); assert.equal(response.headers.get('set-cookie'), null);
    assert.equal((await response.json()).error, 'Email or password is incorrect.');
  }
  const { response, cookie } = await signIn();
  assert.equal(response.status, 200);
  assert.match(response.headers.get('set-cookie'), /^__Host-voiceflow-admin=.+; Path=\/; Secure; HttpOnly; SameSite=Strict; Max-Age=3600$/);
  assert.deepEqual(await response.json(), { ok: true });
  assert.deepEqual(await verifyPasswordSession(request('/', { cookie }), env), { email });
  const session = await createApp().fetch(request('/api/session', { cookie }), env);
  assert.deepEqual(await session.json(), { email, preview: false, authMode: 'password' });
  assert.equal((await createApp().fetch(request('/dashboard.js', { cookie }), env)).status, 200);
  const login = await createApp().fetch(request('/login', { cookie }), env);
  assert.equal(login.status, 303); assert.equal(login.headers.get('location'), '/');
  assert.ok(limitKeys.includes('password-login:192.0.2.1'));
});

test('authenticated dashboard root resolves index.html with exact asset paths', async () => {
  const paths = [];
  const bindings = { ...env, ASSETS: { fetch: async assetRequest => {
    const path = new URL(assetRequest.url).pathname;
    paths.push(path);
    return path === '/index.html'
      ? new Response('<main>Private dashboard</main>', { headers: { 'Content-Type': 'text/html' } })
      : new Response('Not found.', { status: 404 });
  } } };
  const app = createApp();
  const { cookie } = await signIn(bindings);
  for (const path of ['/', '/index.html']) {
    const response = await app.fetch(request(path, { cookie }), bindings);
    assert.equal(response.status, 200);
    assert.match(await response.text(), /Private dashboard/);
    assert.equal(response.headers.get('cache-control'), 'private, no-store');
  }
  const head = await app.fetch(request('/', { cookie, method: 'HEAD' }), bindings);
  assert.equal(head.status, 200);
  assert.equal(await head.text(), '');
  assert.deepEqual(paths, ['/index.html', '/index.html', '/index.html']);
  const signedOut = await app.fetch(request('/'), bindings);
  assert.equal(signedOut.status, 303);
  assert.equal(paths.length, 3, 'signed-out requests must not access assets');
});

test('credential endpoints reject origin spoofing, alternate hosts, malformed content and oversized streams', async () => {
  const app = createApp();
  for (const options of [
    { headers: { Origin: 'https://attacker.invalid' } },
    { headers: { Origin: 'null' } }, { headers: { Origin: '' } },
    { host: 'https://preview.example.invalid' },
    { host: 'http://admin.example.invalid' },
  ]) {
    const { response } = await signIn(env, options);
    assert.equal(response.status, 403);
  }
  const badType = await signIn(env, { headers: { 'Content-Type': 'text/plain' } });
  assert.equal(badType.response.status, 415);
  for (const data of ['{invalid', '{}', '[]', { email, password: '' }]) assert.equal((await app.fetch(request('/api/login', { method: 'POST', data }), env)).status, 400);
  const huge = await app.fetch(request('/api/login', { method: 'POST', data: JSON.stringify({ email, password: 'x'.repeat(5000) }) }), env);
  assert.equal(huge.status, 413);
  assert.equal((await app.fetch(request('/api/login', { method: 'POST', data: { email, password }, headers: { 'Content-Length': '5000' } }), env)).status, 413);
  for (const path of ['/', '/login', '/voiceflow-icon.svg', '/api/session']) assert.equal((await app.fetch(request(path, { host: 'https://alternate.example.invalid' }), env)).status, 403);
});

test('rate limit failures deny sign-in and do not issue cookies', async () => {
  let response = (await signIn({ ...env, LOGIN_RATE_LIMITER: { limit: async () => ({ success: false }) } })).response;
  assert.equal(response.status, 429); assert.equal(response.headers.get('set-cookie'), null);
  response = (await signIn({ ...env, LOGIN_RATE_LIMITER: { limit: async () => { throw new Error('private-internal-error'); } } })).response;
  assert.equal(response.status, 503); assert.doesNotMatch(await response.text(), /private-internal-error/);
  response = (await signIn(env, { headers: { 'CF-Connecting-IP': '' } })).response;
  assert.equal(response.status, 503);
});

test('expired, tampered, duplicated and password-rotated sessions are rejected', async () => {
  const { cookie } = await signIn();
  const raw = cookie.split('=')[1];
  const fingerprint = base64url.encode(new Uint8Array(await crypto.subtle.digest('SHA-256', encoder.encode(verifier))));
  const expired = await new SignJWT({ email, verifier: fingerprint })
    .setProtectedHeader({ alg: 'HS256' }).setSubject(email).setIssuer(origin).setAudience('voiceflow-admin')
    .setIssuedAt(Math.floor(Date.now() / 1000) - 4000).setExpirationTime(Math.floor(Date.now() / 1000) - 60)
    .sign(base64url.decode(env.SESSION_SIGNING_KEY));
  const tampered = `${raw.slice(0, raw.lastIndexOf('.') + 1)}${'a'.repeat(43)}`;
  for (const invalid of [`__Host-voiceflow-admin=${expired}`, `__Host-voiceflow-admin=${tampered}`, `${cookie}; ${cookie}`, '__Host-voiceflow-admin=bad']) {
    assert.equal((await createApp().fetch(request('/api/session', { cookie: invalid }), env)).status, 401);
  }
  const rotated = { ...env, ADMIN_PASSWORD_HASH: await hash('new-synthetic-test-password') };
  assert.equal((await createApp().fetch(request('/api/session', { cookie }), rotated)).status, 401);
});

test('sign-out is same-origin POST only and expires the session cookie', async () => {
  const app = createApp();
  const { cookie } = await signIn();
  assert.equal((await app.fetch(request('/api/logout', { cookie }), env)).status, 405);
  assert.equal((await app.fetch(request('/api/logout', { method: 'POST', cookie }), env)).status, 403);
  const rejected = await app.fetch(request('/api/logout', { method: 'POST', cookie, headers: { Origin: 'https://attacker.invalid' } }), env);
  assert.equal(rejected.status, 403); assert.equal(rejected.headers.get('set-cookie'), null);
  assert.equal((await app.fetch(request('/api/logout', { method: 'POST', cookie, headers: { Origin: origin } }), env)).status, 415);
  const response = await app.fetch(request('/api/logout', { method: 'POST', cookie, data: {} }), env);
  assert.equal(response.status, 200);
  assert.equal(response.headers.get('set-cookie'), '__Host-voiceflow-admin=; Path=/; Secure; HttpOnly; SameSite=Strict; Max-Age=0');
});
