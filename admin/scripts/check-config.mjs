import { readFileSync } from 'node:fs';
import { accessConfig } from '../src/auth.mjs';

const config = JSON.parse(readFileSync(new URL('../wrangler.jsonc', import.meta.url), 'utf8'));
try {
  accessConfig(config.vars || {});
  if (!config.assets?.run_worker_first) throw new Error('Assets must run through the authentication Worker.');
  console.log('Access configuration is present. Before deployment, verify both Worker secrets and the exact-email Access policy in Cloudflare.');
} catch (error) {
  console.error(error.message);
  console.error('Set CF_ACCESS_TEAM_DOMAIN and CF_ACCESS_AUD in admin/wrangler.jsonc. See admin/README.md. No credentials were printed.');
  process.exitCode = 1;
}
