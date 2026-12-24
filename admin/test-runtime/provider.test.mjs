import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { Miniflare, convertV4MiniflareOptions } from 'miniflare';

const root = new URL('../', import.meta.url);
const config = JSON.parse(await readFile(new URL('wrangler.jsonc', root), 'utf8'));

async function runtime(outboundService) {
  const entry = `
    import { providerJSON } from './src/data.mjs';
    export default {
      async fetch(request) {
        try {
          const path = new URL(request.url).pathname;
          return Response.json(await providerJSON('https://provider.example.invalid' + path,
            {headers:{Authorization:'Bearer synthetic-runtime-token'}}, 'Tally'));
        } catch (error) {
          return Response.json({error:error.message,code:error.code},{status:502});
        }
      }
    };
  `;
  return new Miniflare(convertV4MiniflareOptions({
    compatibilityDate: config.compatibility_date,
    compatibilityFlags: config.compatibility_flags,
    modulesRoot: fileURLToPath(root),
    modules: [
      { type: 'ESModule', path: fileURLToPath(new URL('runtime-entry.mjs', root)), contents: entry },
      { type: 'ESModule', path: fileURLToPath(new URL('src/data.mjs', root)), contents: await readFile(new URL('src/data.mjs', root), 'utf8') },
      { type: 'ESModule', path: fileURLToPath(new URL('public/model.js', root)), contents: await readFile(new URL('public/model.js', root), 'utf8') },
    ],
    cf: false,
    // Every outbound request stays in this synthetic fixture, without DNS or
    // live API traffic. No real keys or customer submissions are loaded.
    outboundService,
  }));
}

test('configured Workers runtime can send the real provider request options', async () => {
  let calls = 0;
  const mf = await runtime(async request => {
    calls++;
    assert.equal(request.url, 'https://provider.example.invalid/submissions');
    assert.equal(request.headers.get('Authorization'), 'Bearer synthetic-runtime-token');
    return Response.json({ submissions: [], hasMore: false });
  });
  try {
    const response = await mf.dispatchFetch('https://review.example.invalid/submissions');
    assert.equal(response.status, 200);
    assert.deepEqual(await response.json(), { submissions: [], hasMore: false });
    assert.equal(calls, 1);
  } finally { await mf.dispose(); }
});

test('Workers runtime rejects provider redirects without forwarding credentials', async () => {
  const destinations = [];
  const mf = await runtime(async request => {
    destinations.push(new URL(request.url).origin);
    return new Response(null, { status: 302, headers: { Location: 'https://other.example.invalid/collect' } });
  });
  try {
    const response = await mf.dispatchFetch('https://review.example.invalid/redirect');
    assert.equal(response.status, 502);
    assert.equal((await response.json()).code, 'connection');
    assert.ok(destinations.length > 0 && destinations.length <= 2);
    assert.ok(destinations.every(value => value === 'https://provider.example.invalid'));
  } finally { await mf.dispose(); }
});
