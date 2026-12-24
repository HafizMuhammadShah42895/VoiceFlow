import test, { before } from 'node:test';
import assert from 'node:assert/strict';
import { generateKeyPair, SignJWT, exportJWK, createLocalJWKSet } from 'jose';
import { verifyAccess, AccessError } from '../src/auth.mjs';
import { createApp } from '../src/worker.mjs';
import { analytics, dateRange, normalizeSubmission, providerJSON, submissionsPage, summarizeSubmissions, csv } from '../src/data.mjs';

const env = {
  ADMIN_EMAIL: 'owner@example.invalid', CF_ACCESS_TEAM_DOMAIN: 'https://example.cloudflareaccess.com',
  CF_ACCESS_AUD: 'a'.repeat(64), CLOUDFLARE_ACCOUNT_ID: 'b'.repeat(32),
  ANALYTICS_HOSTNAME: 'example.github.io', ANALYTICS_PATH_PREFIX: '/VoiceFlow', TALLY_FORM_ID: 'sampleForm',
  CF_ANALYTICS_API_TOKEN: 'synthetic-cloudflare-secret', TALLY_API_KEY: 'synthetic-tally-secret',
};
let privateKey, jwks;
before(async () => {
  const keys = await generateKeyPair('RS256');
  privateKey = keys.privateKey;
  const publicJwk = await exportJWK(keys.publicKey);
  jwks = createLocalJWKSet({ keys: [{ ...publicJwk, kid: 'test-key', alg: 'RS256' }] });
});

async function signed(overrides = {}, options = {}) {
  return new SignJWT({ email: env.ADMIN_EMAIL, ...overrides })
    .setProtectedHeader({ alg: 'RS256', kid: 'test-key' }).setSubject('test-user')
    .setIssuer(options.issuer || env.CF_ACCESS_TEAM_DOMAIN).setAudience(options.audience || env.CF_ACCESS_AUD)
    .setIssuedAt().setExpirationTime(options.expiration || '5m').sign(privateKey);
}
const req = (token, path = '/') => new Request(`https://admin.example.invalid${path}`, { headers: token ? { 'Cf-Access-Jwt-Assertion': token } : {} });
const range = () => dateRange(new URLSearchParams('period=7d'), new Date('2026-12-24T12:00:00Z'));
const json = value => new Response(JSON.stringify(value), { headers: { 'content-type': 'application/json' } });

test('accepts a signed Access JWT only for the configured owner', async () => {
  assert.deepEqual(await verifyAccess(req(await signed()), env, jwks), { email: env.ADMIN_EMAIL });
  await assert.rejects(verifyAccess(req(await signed({ email: 'other@example.invalid' })), env, jwks), AccessError);
});

test('rejects missing, malformed, expired, wrong-issuer and wrong-audience tokens', async () => {
  for (const token of [null, 'bad-token', await signed({}, { expiration: Math.floor(Date.now() / 1000) - 60 }), await signed({}, { issuer: 'https://other.cloudflareaccess.com' }), await signed({}, { audience: 'c'.repeat(64) })]) {
    await assert.rejects(verifyAccess(req(token), env, jwks), AccessError);
  }
  const unsignedEmail = new Request('https://admin.example.invalid/', { headers: { 'Cf-Access-Authenticated-User-Email': env.ADMIN_EMAIL } });
  await assert.rejects(verifyAccess(unsignedEmail, env, jwks), AccessError);
});

test('refuses unsafe or incomplete Access configuration', async () => {
  for (const patch of [{ CF_ACCESS_TEAM_DOMAIN: '' }, { CF_ACCESS_TEAM_DOMAIN: 'http://example.cloudflareaccess.com' }, { CF_ACCESS_TEAM_DOMAIN: 'https://attacker.invalid' }, { CF_ACCESS_AUD: '' }, { ADMIN_EMAIL: '' }]) {
    await assert.rejects(verifyAccess(req(await signed()), { ...env, ...patch }, jwks), error => error.status === 503);
  }
});

test('assets and APIs both enforce auth before accessing any provider or asset binding', async () => {
  let touched = false;
  const app = createApp({ authenticate: (request, bindings) => verifyAccess(request, bindings, jwks), fetcher: async () => { touched = true; throw new Error('unexpected'); } });
  const bindings = { ...env, ASSETS: { fetch: async () => { touched = true; return new Response('asset'); } } };
  for (const path of ['/', '/dashboard.js', '/model.js', '/api/session', '/api/submissions', '/api/analytics']) {
    const response = await app.fetch(req(null, path), bindings);
    assert.equal(response.status, 403);
    assert.equal(response.headers.get('cache-control'), 'private, no-store');
  }
  assert.equal(touched, false);
  const asset = await app.fetch(req(await signed(), '/dashboard.js'), bindings);
  assert.equal(asset.status, 200);
  assert.match(asset.headers.get('content-security-policy'), /frame-ancestors 'none'/);
  const session = await app.fetch(req(await signed(), '/api/session'), bindings);
  assert.deepEqual(await session.json(), { email: env.ADMIN_EMAIL, preview: false });
});

test('missing production configuration fails closed; methods and unknown endpoints are rejected', async () => {
  assert.equal((await createApp().fetch(req(null), {})).status, 503);
  const app = createApp({ authenticate: async () => ({ email: env.ADMIN_EMAIL }) });
  assert.equal((await app.fetch(new Request('https://admin.example.invalid/api/session', { method: 'POST' }), env)).status, 405);
  assert.equal((await app.fetch(req(null, '/api/unknown'), env)).status, 404);
  assert.equal((await app.fetch(req(null, '/api/submissions?page=-1'), env)).status, 400);
});

test('date ranges use UTC calendar days, handle today and reject invalid dates/ranges', () => {
  assert.equal(range().start, '2026-12-18T00:00:00.000Z');
  assert.equal(dateRange(new URLSearchParams('period=today'), new Date('2026-12-24T12:00:00Z')).start, '2026-12-24T00:00:00.000Z');
  for (const query of ['period=nope', 'period=custom&from=2026-02-30&to=2026-03-02', 'period=custom&from=2026-01-01&to=2026-12-01', 'period=custom&from=2026-12-24&to=2026-12-23']) assert.throws(() => dateRange(new URLSearchParams(query)));
});

test('pagination keeps a fixed time snapshot rather than shifting when new requests arrive', () => {
  const params = new URLSearchParams('period=7d&asOf=2026-12-24T08:00:00Z');
  assert.deepEqual(dateRange(params, new Date('2026-12-24T09:00:00Z')), dateRange(params, new Date('2026-12-24T10:00:00Z')));
  assert.throws(() => dateRange(new URLSearchParams('asOf=not-a-date')));
});

test('analytics query scopes the hostname AND VoiceFlow path; handles real zero results', async () => {
  const result = await analytics(env, range(), async (url, options) => {
    assert.equal(url, 'https://api.cloudflare.com/client/v4/graphql');
    const query = JSON.parse(options.body).query;
    assert.match(query, /requestHost:"example.github.io"/);
    assert.match(query, /requestPath_like:"\/VoiceFlow\/%"/);
    assert.match(query, /requestPath:"\/VoiceFlow"/);
    assert.doesNotMatch(query, /synthetic-cloudflare-secret/);
    return json({ data: { viewer: { accounts: [{ totals: [], daily: [], pages: [], referrers: [] }] } } });
  });
  assert.equal(result.visits, 0); assert.equal(result.pageViews, 0); assert.equal(result.daily.length, 7);
});

test('provider failures remain errors and never leak raw messages or secrets', async () => {
  await assert.rejects(analytics(env, range(), async () => json({ errors: [{ message: env.CF_ANALYTICS_API_TOKEN }] })), error => error.code === 'query' && !error.message.includes(env.CF_ANALYTICS_API_TOKEN));
  const app = createApp({ authenticate: async () => ({ email: env.ADMIN_EMAIL }), fetcher: async () => new Response(env.TALLY_API_KEY, { status: 401 }) });
  const response = await app.fetch(req(null, '/api/submissions'), env);
  assert.equal(response.status, 502);
  const text = await response.text();
  assert.match(text, /credentials/); assert.doesNotMatch(text, /synthetic-tally-secret/);
  await assert.rejects(analytics({}, range()), error => error.code === 'setup');
});

test('provider GET recovers from one transport failure with a fresh bounded request', async () => {
  let calls = 0;
  const signals = [];
  const value = await providerJSON('https://api.tally.so/forms/sampleForm/submissions',
    { headers: { Authorization: `Bearer ${env.TALLY_API_KEY}` } }, 'Tally', async (url, options) => {
      calls++;
      assert.equal(url, 'https://api.tally.so/forms/sampleForm/submissions');
      assert.equal(options.headers.Authorization, `Bearer ${env.TALLY_API_KEY}`);
      assert.equal(options.redirect, 'error');
      assert.ok(options.signal instanceof AbortSignal);
      signals.push(options.signal);
      if (calls === 1) throw new TypeError('synthetic private transport error');
      return json({ hasMore: false, submissions: [] });
    });
  assert.equal(calls, 2);
  assert.notEqual(signals[0], signals[1]);
  assert.deepEqual(value, { hasMore: false, submissions: [] });
});

test('provider retries stay bounded and never repeat rejected credentials, rate limits or POSTs', async () => {
  let calls = 0;
  await assert.rejects(providerJSON('https://api.tally.so/', {}, 'Tally', async () => {
    calls++; throw new Error(env.TALLY_API_KEY);
  }), error => error.code === 'connection' && !error.message.includes(env.TALLY_API_KEY));
  assert.equal(calls, 2);
  for (const status of [401, 403, 429, 503]) {
    calls = 0;
    await assert.rejects(providerJSON('https://api.tally.so/', {}, 'Tally', async () => {
      calls++; return new Response('private provider body', { status });
    }), error => !error.message.includes('private provider body'));
    assert.equal(calls, 1);
  }
  calls = 0;
  await assert.rejects(providerJSON('https://api.cloudflare.com/client/v4/graphql', { method: 'POST' }, 'Cloudflare', async () => {
    calls++; throw new Error('private provider failure');
  }), error => error.code === 'connection');
  assert.equal(calls, 1);
});

const questions = [
  { id: 'email', type: 'INPUT_EMAIL', title: 'Email' },
  { id: 'os', type: 'DROPDOWN', title: 'Operating system', fields: [{ uuid: 'option-linux', title: 'Linux' }] },
];
const submission = { id: 'one', isCompleted: true, submittedAt: '2026-12-24T09:00:00Z', responses: [{ questionId: 'email', answer: 'sample@example.invalid' }, { questionId: 'os', answer: ['option-linux'] }] };

test('Tally contract: resolves dropdown option IDs, hidden platform, and UTC dates', () => {
  const row = normalizeSubmission(submission, questions);
  assert.equal(row.email, 'sample@example.invalid'); assert.equal(row.platform, 'Linux'); assert.equal(row.submittedAt, '2026-12-24T09:00:00.000Z');
  const hidden = normalizeSubmission({ ...submission, responses: [...submission.responses, { questionId: 'hidden', answer: 'macOS' }] }, [...questions, { id: 'hidden', type: 'HIDDEN_FIELDS', title: 'download_platform' }]);
  assert.equal(hidden.platform, 'macOS');
});

test('Tally grouped hidden-field contract reads only download_platform from an untitled question', () => {
  // Matches the published form's API schema, with synthetic IDs and addresses.
  const hiddenQuestions = [questions[0], {
    id: 'hidden-group', type: 'HIDDEN_FIELDS', title: null, isDeleted: false,
    fields: [
      { uuid: 'platform-field', type: 'HIDDEN_FIELD', title: 'download_platform' },
      { uuid: 'other-field', type: 'HIDDEN_FIELD', title: 'campaign' },
    ],
  }];
  for (const platform of ['Windows', 'Linux', 'macOS']) {
    const row = normalizeSubmission({
      ...submission, id: `synthetic-${platform}`,
      responses: [submission.responses[0], {
        questionId: 'hidden-group',
        answer: { campaign: 'unrelated private value', download_platform: platform },
        formattedAnswer: 'unrelated formatted data',
      }],
    }, hiddenQuestions);
    assert.deepEqual(row, {
      id: `synthetic-${platform}`, email: 'sample@example.invalid', platform,
      submittedAt: '2026-12-24T09:00:00.000Z',
    });
  }
  for (const answer of [{ campaign: 'Windows' }, { download_platform: { campaign: 'Linux' } }]) {
    const row = normalizeSubmission({
      ...submission, responses: [{ questionId: 'hidden-group', answer, formattedAnswer: 'macOS' }],
    }, hiddenQuestions);
    assert.equal(row.platform, 'Unknown');
  }
  const unrelated = normalizeSubmission({
    ...submission, responses: [{ questionId: 'other-hidden', answer: { campaign: 'Windows' } }],
  }, [{ id: 'other-hidden', type: 'HIDDEN_FIELDS', title: null,
    fields: [{ title: 'campaign', type: 'HIDDEN_FIELD' }] }]);
  assert.equal(unrelated.platform, 'Unknown');
});

test('Tally filters completed submissions by range, paginates and excludes raw preview URLs', async () => {
  const result = await submissionsPage(env, range(), 2, async (input, options) => {
    const url = new URL(input);
    assert.equal(url.hostname, 'api.tally.so'); assert.equal(url.searchParams.get('page'), '2');
    assert.equal(url.searchParams.get('filter'), 'completed'); assert.equal(url.searchParams.get('startDate'), range().start);
    assert.equal(options.headers.Authorization, `Bearer ${env.TALLY_API_KEY}`);
    return json({ questions, hasMore: true, submissions: [{ ...submission, previewUrl: 'private-signed-url' }, { ...submission, id: 'partial', isCompleted: false }, { ...submission, id: 'old', submittedAt: '2026-01-01T00:00:00Z' }] });
  });
  assert.equal(result.rows.length, 1); assert.equal(result.nextPage, 3); assert.equal('previewUrl' in result.rows[0], false);
});

test('summaries count submissions separately from distinct addresses; CSV neutralizes formulas', () => {
  const row = normalizeSubmission(submission, questions);
  const totals = summarizeSubmissions([row, { ...row, id: 'two', email: row.email.toUpperCase() }], range());
  assert.equal(totals.requests, 2); assert.equal(totals.uniqueEmails, 1); assert.equal(totals.platforms.Linux, 2);
  const output = csv([{ ...row, email: '=HYPERLINK("bad")' }, { ...row, email: ' @SUM(1)' }]);
  assert.match(output, /"'=HYPERLINK\(""bad""\)"/); assert.match(output, /"' @SUM/);
});
