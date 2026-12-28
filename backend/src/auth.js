import { createRemoteJWKSet, jwtVerify } from 'jose';
import { pool, databaseConfigured } from './store.js';

const authMode = (process.env.AUTH_MODE || '').trim().toLowerCase();
const issuer = (process.env.OIDC_ISSUER || '').trim();
const audience = (process.env.OIDC_AUDIENCE || '').trim();
const provider = (process.env.OIDC_PROVIDER || 'oidc').trim();
const jwksUrlValue = (process.env.OIDC_JWKS_URL || '').trim();

let jwks;
let issuerIsHttps = false;
let jwksIsHttps = false;

try {
  issuerIsHttps = new URL(issuer).protocol === 'https:';
} catch {}
try {
  jwksIsHttps = new URL(jwksUrlValue).protocol === 'https:';
} catch {}

export const authChecks = {
  authModeIsOidc: authMode === 'oidc',
  audiencePresent: Boolean(audience),
  issuerIsHttps,
  jwksUrlIsHttps: jwksIsHttps,
  providerPresent: Boolean(provider)
};

const authConfigurationValid = Object.values(authChecks).every(Boolean);

if (authConfigurationValid) {
  jwks = createRemoteJWKSet(new URL(jwksUrlValue));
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
      audience,
      algorithms: ['RS256', 'ES256']
    });
    payload = verified.payload;
    const acceptedGoogleIssuers = ['https://accounts.google.com', 'accounts.google.com'];
    if (!acceptedGoogleIssuers.includes(payload.iss)) {
      return res.status(401).json({ error: 'invalid_identity_issuer' });
    }
    if (typeof payload.sub !== 'string' || !payload.sub.trim()) {
      return res.status(401).json({ error: 'invalid_identity_token' });
    }
  } catch (error) {
    const verificationCode = error.code || error.name || 'NO_CODE';
    const cause = error.cause;
    const verificationCauseCode = cause?.code || null;
    const verificationCauseName = cause?.name || null;
    const verificationMessage = typeof error.message === 'string'
      ? error.message.slice(0, 300)
      : null;
    console.error('OIDC token verification failed:', {
      verificationCode,
      verificationName: error.name || null,
      verificationMessage,
      verificationCauseCode,
      verificationCauseName
    });
    return res.status(401).json({
      error: 'invalid_or_expired_token',
      verificationCode,
      verificationName: error.name || null,
      verificationMessage,
      verificationCauseCode,
      verificationCauseName
    });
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
