import { AccessError, verifyAccess } from './auth.mjs';
import { passwordConfig, requireCanonicalOrigin, requireSameOrigin, readJsonBody, login, sessionCookie, verifyPasswordSession } from './password-auth.mjs';
import { ProviderError, analytics, dateRange, submissionsPage } from './data.mjs';

export const securityHeaders = {
  'Cache-Control': 'private, no-store',
  'X-Content-Type-Options': 'nosniff',
  'X-Frame-Options': 'DENY',
  'Referrer-Policy': 'no-referrer',
  'Permissions-Policy': 'camera=(), microphone=(), geolocation=()',
  'Cross-Origin-Resource-Policy': 'same-origin',
  'Strict-Transport-Security': 'max-age=31536000',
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

export function createApp({ fetcher = fetch, authenticate } = {}) {
  return {
    async fetch(request, env) {
      try {
        const url = new URL(request.url);
        const mode = env.AUTH_MODE || 'access';
        if (!['access', 'password'].includes(mode)) throw new AccessError('Dashboard sign-in is not configured yet.', 503);
        let config;
        if (mode === 'password') {
          config = passwordConfig(env);
          requireCanonicalOrigin(request, config);
          if (url.pathname === '/api/login') {
            if (request.method !== 'POST') return secured(json({ error: 'Method not allowed.' }, 405));
            const cookie = await login(request, env, config);
            const response = json({ ok: true });
            response.headers.set('Set-Cookie', cookie);
            return secured(response);
          }
          if (url.pathname === '/api/logout') {
            if (request.method !== 'POST') return secured(json({ error: 'Method not allowed.' }, 405));
            requireSameOrigin(request, config);
            await readJsonBody(request);
            const response = json({ ok: true });
            response.headers.set('Set-Cookie', sessionCookie());
            return secured(response);
          }
          if (['/login', '/login.html', '/login.css', '/login.js', '/voiceflow-icon.svg'].includes(url.pathname)) {
            if (!['GET', 'HEAD'].includes(request.method)) return secured(json({ error: 'Method not allowed.' }, 405));
            if (['/login', '/login.html'].includes(url.pathname)) {
              try {
                await verifyPasswordSession(request, env, config);
                return secured(new Response(null, { status: 303, headers: { Location: '/' } }));
              } catch (error) { if (!(error instanceof AccessError) || error.status !== 401) throw error; }
            }
            const assetRequest = url.pathname === '/login' ? new Request(new URL('/login.html', url), request) : request;
            const response = await env.ASSETS.fetch(assetRequest);
            return secured(request.method === 'HEAD' ? new Response(null, response) : response);
          }
        }
        // Authentication applies before every private asset and provider request.
        let identity;
        try { identity = await (authenticate || (mode === 'password' ? verifyPasswordSession : verifyAccess))(request, env); }
        catch (error) {
          if (mode === 'password' && error instanceof AccessError && error.status === 401 && ['GET', 'HEAD'].includes(request.method) && ['/', '/index.html'].includes(url.pathname)) {
            return secured(new Response(null, { status: 303, headers: { Location: '/login' } }));
          }
          throw error;
        }
        if (!['GET', 'HEAD'].includes(request.method)) return secured(json({ error: 'Method not allowed.' }, 405));
        let response;
        if (url.pathname === '/api/session') {
          response = json({ email: identity.email, preview: false, ...(mode === 'password' ? { authMode: 'password' } : {}) });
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
          // HTML handling is disabled so login assets keep their explicit names.
          // Resolve the dashboard entry point after authentication as well.
          const assetRequest = url.pathname === '/' ? new Request(new URL('/index.html', url), request) : request;
          response = await env.ASSETS.fetch(assetRequest);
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
