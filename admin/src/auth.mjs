import { createRemoteJWKSet, jwtVerify } from 'jose';

const keySets = new Map();

export class AccessError extends Error {
  constructor(message, status = 403) {
    super(message);
    this.status = status;
  }
}

export function accessConfig(env) {
  const issuer = String(env.CF_ACCESS_TEAM_DOMAIN || '').replace(/\/$/, '');
  const audience = String(env.CF_ACCESS_AUD || '').trim();
  const email = String(env.ADMIN_EMAIL || '').trim().toLowerCase();
  if (!/^https:\/\/[a-z0-9-]+\.cloudflareaccess\.com$/.test(issuer)
      || !/^[a-f0-9]{64}$/.test(audience)
      || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    throw new AccessError('Dashboard sign-in is not configured yet.', 503);
  }
  return { issuer, audience, email };
}

export async function verifyAccess(request, env, resolver) {
  const config = accessConfig(env);
  const token = request.headers.get('Cf-Access-Jwt-Assertion');
  if (!token || token.length > 16384) throw new AccessError('Sign in through Cloudflare Access.');
  if (!resolver) {
    if (!keySets.has(config.issuer)) {
      if (keySets.size > 4) keySets.clear();
      keySets.set(config.issuer, createRemoteJWKSet(new URL(`${config.issuer}/cdn-cgi/access/certs`), {
        timeoutDuration: 5000,
      }));
    }
    resolver = keySets.get(config.issuer);
  }
  try {
    const { payload } = await jwtVerify(token, resolver, {
      issuer: config.issuer,
      audience: config.audience,
      algorithms: ['RS256'],
      requiredClaims: ['exp', 'iat', 'sub', 'email'],
      clockTolerance: 5,
    });
    if (String(payload.email || '').toLowerCase() !== config.email) {
      throw new AccessError('This account does not have dashboard access.');
    }
    return { email: config.email };
  } catch {
    // Never return raw JWT/library errors, headers, keys or provider responses.
    throw new AccessError('This sign-in could not be verified. Sign in again.');
  }
}
