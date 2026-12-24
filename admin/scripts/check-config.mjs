import { readFileSync } from 'node:fs';
import { accessConfig } from '../src/auth.mjs';
import { passwordConfig } from '../src/password-auth.mjs';

const config = JSON.parse(readFileSync(new URL('../wrangler.jsonc', import.meta.url), 'utf8'));
try {
  const flags = config.compatibility_flags || [];
  if (flags.includes('no_fetch_redirect_error') ||
      (config.compatibility_date < '2026-12-22' && !flags.includes('fetch_redirect_error'))) {
    throw new Error('Enable fetch_redirect_error for authenticated provider requests on this Workers compatibility date.');
  }
  const vars = config.vars || {};
  const mode = vars.AUTH_MODE || 'access';
  if (mode === 'password') {
    passwordConfig(vars, { requireSecrets: false });
    const limiter = config.ratelimits?.find(binding => binding.name === 'LOGIN_RATE_LIMITER');
    if (!limiter || !/^[1-9]\d*$/.test(limiter.namespace_id) || limiter.simple?.limit !== 5 || limiter.simple?.period !== 60) throw new Error('Configure LOGIN_RATE_LIMITER for five login attempts per minute.');
    if (config.preview_urls !== false || config.workers_dev !== true) throw new Error('Disable preview URLs and keep the canonical workers.dev hostname enabled.');
  } else if (mode === 'access') accessConfig(vars);
  else throw new Error('AUTH_MODE must be password or access.');
  if (!config.assets?.run_worker_first) throw new Error('Assets must run through the authentication Worker.');
  console.log(`${mode} sign-in configuration is present. Verify required encrypted Worker secrets before deployment; runtime fails closed if they are missing.`);
} catch (error) {
  console.error(error.message);
  console.error('Check admin/wrangler.jsonc and admin/README.md. No credentials were printed.');
  process.exitCode = 1;
}
