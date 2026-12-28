import { createRemoteJWKSet, jwtVerify } from 'jose';
import { pool, databaseConfigured } from './store.js';

const issuer = process.env.OIDC_ISSUER;
const audience = process.env.OIDC_AUDIENCE;
const provider = process.env.OIDC_PROVIDER || 'oidc';
let jwks;
let authConfigurationValid = false;

try {
  const jwksUrl = new URL(process.env.OIDC_JWKS_URL || '');
  const issuerUrl = new URL(issuer || '');
  if (
    process.env.AUTH_MODE === 'oidc' &&
    audience &&
    issuerUrl.protocol === 'https:' &&
    jwksUrl.protocol === 'https:' &&
    provider.trim()
  ) {
    jwks = createRemoteJWKSet(jwksUrl);
    authConfigurationValid = true;
  }
} catch {
  authConfigurationValid = false;
}

export const authStatus = authConfigurationValid ? 'oidc_ready' : 'disabled_fail_closed';

export async function requireAuth(req, res, next) {
  if (!authConfigurationValid) {
    return res.status(503).json({
      error: 'authentication_not_configured',
      message: 'A verified OIDC identity provider must be configured before private APIs can be used.'
    });
  }
  if (!databaseConfigured) {
    return res.status(503).json({ error: 'database_not_configured' });
  }

  const authorization = req.get('authorization') || '';
  const match = authorization.match(/^Bearer\s+(.+)$/i);
  if (!match) return res.status(401).json({ error: 'missing_bearer_token' });

  let payload;
  try {
    const verified = await jwtVerify(match[1], jwks, {
      issuer,
      audience,
      algorithms: ['RS256', 'ES256']
    });
    payload = verified.payload;
    if (typeof payload.sub !== 'string' || !payload.sub.trim()) {
      return res.status(401).json({ error: 'invalid_identity_token' });
    }
  } catch {
    return res.status(401).json({ error: 'invalid_or_expired_token' });
  }

  try {
    const email = typeof payload.email === 'string' ? payload.email.toLowerCase() : null;
    const result = await pool.query(
      `INSERT INTO users (auth_provider, auth_subject, email)
       VALUES ($1, $2, $3)
       ON CONFLICT (auth_provider, auth_subject)
       DO UPDATE SET email = EXCLUDED.email
       RETURNING id, email`,
      [provider, payload.sub, email]
    );
    req.user = result.rows[0];
    return next();
  } catch (error) {
    console.error('Authenticated user lookup failed:', error.code || 'NO_CODE');
    return res.status(503).json({ error: 'identity_store_unavailable' });
  }
}
