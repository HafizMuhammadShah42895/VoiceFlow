import { SignJWT, jwtVerify, base64url } from 'jose';
import { AccessError } from './auth.mjs';

const encoder = new TextEncoder();
const COOKIE = '__Host-voiceflow-admin';
const MAX_BODY_BYTES = 4096;
const SESSION_SECONDS = 3600;
const compareMessage = encoder.encode('VoiceFlow Desk password verification');

function configurationError() {
  return new AccessError('Dashboard sign-in is not configured yet.', 503);
}

function decode(value, min, max = min) {
  if (typeof value !== 'string' || !/^[A-Za-z0-9_-]+$/.test(value)) throw configurationError();
  let bytes;
  try { bytes = base64url.decode(value); } catch { throw configurationError(); }
  if (bytes.length < min || bytes.length > max || base64url.encode(bytes) !== value) throw configurationError();
  return bytes;
}

export function passwordConfig(env, { requireSecrets = true } = {}) {
  const email = String(env.ADMIN_EMAIL || '').trim().toLowerCase();
  const origin = String(env.ADMIN_ORIGIN || '');
  let parsed;
  try { parsed = new URL(origin); } catch { throw configurationError(); }
  if (parsed.protocol !== 'https:' || parsed.origin !== origin || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw configurationError();
  if (!requireSecrets) return { email, origin };
  const verifier = String(env.ADMIN_PASSWORD_HASH || '');
  const parts = verifier.split('$');
  if (parts.length !== 4 || parts[0] !== 'pbkdf2_sha256' || parts[1] !== '100000') throw configurationError();
  const salt = decode(parts[2], 16, 64);
  const digest = decode(parts[3], 32);
  const signingKey = decode(env.SESSION_SIGNING_KEY, 32, 128);
  if (typeof env.LOGIN_RATE_LIMITER?.limit !== 'function') throw configurationError();
  return { email, origin, verifier, salt, digest, signingKey };
}

export function requireCanonicalOrigin(request, config) {
  if (new URL(request.url).origin !== config.origin) throw new AccessError('This dashboard address is not available.', 403);
}

export function requireSameOrigin(request, config) {
  requireCanonicalOrigin(request, config);
  if (request.headers.get('Origin') !== config.origin) throw new AccessError('This request could not be accepted.', 403);
}

export async function readJsonBody(request) {
  if (!/^application\/json(?:\s*;\s*charset=utf-8)?$/i.test(request.headers.get('Content-Type') || '')) throw new AccessError('Use a JSON request.', 415);
  const declared = request.headers.get('Content-Length');
  if (declared && (!/^\d+$/.test(declared) || Number(declared) > MAX_BODY_BYTES)) throw new AccessError('This request is too large.', 413);
  if (!request.body) throw new AccessError('Use a JSON request.', 400);
  const reader = request.body.getReader();
  const chunks = [];
  let length = 0;
  try {
    while (true) {
      const part = await reader.read();
      if (part.done) break;
      length += part.value.byteLength;
      if (length > MAX_BODY_BYTES) { await reader.cancel(); throw new AccessError('This request is too large.', 413); }
      chunks.push(part.value);
    }
  } finally { reader.releaseLock(); }
  const bytes = new Uint8Array(length);
  let offset = 0;
  for (const chunk of chunks) { bytes.set(chunk, offset); offset += chunk.byteLength; }
  let value;
  try { value = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes)); } catch { throw new AccessError('Use a JSON request.', 400); }
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new AccessError('Use a JSON request.', 400);
  return value;
}

export async function readCredentials(request) {
  const value = await readJsonBody(request);
  if (!value || typeof value.email !== 'string' || typeof value.password !== 'string' || value.email.length > 254 || !value.password.length || value.password.length > 1024) throw new AccessError('Enter your email and password.', 400);
  return { email: value.email.trim().toLowerCase(), password: value.password };
}

async function passwordMatches(password, config) {
  const material = await crypto.subtle.importKey('raw', encoder.encode(password), 'PBKDF2', false, ['deriveBits']);
  const derived = new Uint8Array(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: config.salt, iterations: 100000 }, material, 256));
  // Delegate comparison to Web Crypto's HMAC verification, avoiding a JavaScript byte comparison.
  const expected = await crypto.subtle.importKey('raw', config.digest, { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const candidate = await crypto.subtle.importKey('raw', derived, { name: 'HMAC', hash: 'SHA-256' }, false, ['verify']);
  const tag = await crypto.subtle.sign('HMAC', expected, compareMessage);
  return crypto.subtle.verify('HMAC', candidate, tag, compareMessage);
}

async function fingerprint(config) {
  return base64url.encode(new Uint8Array(await crypto.subtle.digest('SHA-256', encoder.encode(config.verifier))));
}

export function sessionCookie(token = '') {
  return `${COOKIE}=${token}; Path=/; Secure; HttpOnly; SameSite=Strict; Max-Age=${token ? SESSION_SECONDS : 0}`;
}

export async function login(request, env, config) {
  requireSameOrigin(request, config);
  // This Cloudflare-controlled header identifies login attempts before authentication.
  const ip = request.headers.get('CF-Connecting-IP');
  if (!ip || ip.length > 64) throw configurationError();
  let allowed;
  try { allowed = await env.LOGIN_RATE_LIMITER.limit({ key: `password-login:${ip}` }); } catch { throw configurationError(); }
  if (allowed?.success !== true) throw new AccessError('Too many sign-in attempts. Wait a minute and try again.', 429);
  const credentials = await readCredentials(request);
  const matches = await passwordMatches(credentials.password, config);
  if (!matches || credentials.email !== config.email) throw new AccessError('Email or password is incorrect.', 401);
  const token = await new SignJWT({ email: config.email, verifier: await fingerprint(config) })
    .setProtectedHeader({ alg: 'HS256', typ: 'JWT' }).setSubject(config.email)
    .setIssuer(config.origin).setAudience('voiceflow-admin').setIssuedAt().setExpirationTime('1h')
    .sign(config.signingKey);
  return sessionCookie(token);
}

export async function verifyPasswordSession(request, env, suppliedConfig) {
  const config = suppliedConfig || passwordConfig(env);
  requireCanonicalOrigin(request, config);
  const cookies = (request.headers.get('Cookie') || '').split(';').map(value => value.trim()).filter(value => value.startsWith(`${COOKIE}=`));
  if (cookies.length !== 1) throw new AccessError('Sign in to view your dashboard.', 401);
  const token = cookies[0].slice(COOKIE.length + 1);
  if (!token || token.length > 4096) throw new AccessError('Sign in to view your dashboard.', 401);
  try {
    const { payload } = await jwtVerify(token, config.signingKey, {
      issuer: config.origin, audience: 'voiceflow-admin', algorithms: ['HS256'],
      requiredClaims: ['exp', 'iat', 'sub', 'email', 'verifier'], maxTokenAge: '1h',
    });
    if (payload.email !== config.email || payload.sub !== config.email || payload.verifier !== await fingerprint(config)) throw new Error('Invalid session');
    return { email: config.email };
  } catch { throw new AccessError('Your sign-in has expired. Sign in again.', 401); }
}
