import { AccessError, verifyAccess } from './auth.mjs';
import { ProviderError, analytics, dateRange, submissionsPage } from './data.mjs';

export const securityHeaders = {
  'Cache-Control': 'private, no-store',
  'X-Content-Type-Options': 'nosniff',
  'X-Frame-Options': 'DENY',
  'Referrer-Policy': 'no-referrer',
  'Permissions-Policy': 'camera=(), microphone=(), geolocation=()',
  'Content-Security-Policy': "default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data:; connect-src 'self'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'self'",
};

function secured(response) {
  const result = new Response(response.body, response);
  for (const [name, value] of Object.entries(securityHeaders)) result.headers.set(name, value);
  return result;
}

function json(body, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json; charset=utf-8' } });
}

export function createApp({ fetcher = fetch, authenticate = verifyAccess } = {}) {
  return {
    async fetch(request, env) {
      try {
        // Applies before assets as well as APIs, including preview/alternate hosts.
        const identity = await authenticate(request, env);
        const url = new URL(request.url);
        if (!['GET', 'HEAD'].includes(request.method)) return secured(json({ error: 'Method not allowed.' }, 405));
        let response;
        if (url.pathname === '/api/session') {
          response = json({ email: identity.email, preview: false });
        } else if (url.pathname === '/api/analytics') {
          let range;
          try { range = dateRange(url.searchParams); } catch (error) { return secured(json({ error: error.message }, 400)); }
          response = json({ range, data: await analytics(env, range, fetcher), fetchedAt: new Date().toISOString() });
        } else if (url.pathname === '/api/submissions') {
          let range;
          try { range = dateRange(url.searchParams); } catch (error) { return secured(json({ error: error.message }, 400)); }
          const page = url.searchParams.get('page') || '1';
          if (!/^[1-9]\d{0,5}$/.test(page)) return secured(json({ error: 'Invalid page number.' }, 400));
          response = json({ range, ...await submissionsPage(env, range, Number(page), fetcher), fetchedAt: new Date().toISOString() });
        } else if (url.pathname.startsWith('/api/')) {
          response = json({ error: 'Not found.' }, 404);
        } else if (['/', '/index.html', '/dashboard.css', '/dashboard.js', '/model.js', '/voiceflow-icon.svg'].includes(url.pathname)) {
          response = await env.ASSETS.fetch(request);
        } else response = new Response('Not found.', { status: 404 });
        return secured(request.method === 'HEAD' ? new Response(null, response) : response);
      } catch (error) {
        if (error instanceof AccessError) return secured(json({ error: error.message }, error.status));
        if (error instanceof ProviderError) return secured(json({ error: error.message, service: error.service, code: error.code }, 502));
        // No raw exceptions or request data are logged or returned.
        return secured(json({ error: 'The dashboard could not complete this request. Try again.' }, 500));
      }
    },
  };
}

export default createApp();
