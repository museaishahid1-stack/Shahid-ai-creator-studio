# Shahid AI Creator Studio — Backend

This folder contains the Node.js API used by the static GitHub Pages frontend.

## Current capabilities

- `GET /api/health`: API, database, schema, authentication readiness.
- `GET /api/shotstack/status`: read-only check of the configured Shotstack Sandbox key. It does not create a render.
- `GET /api/auth/me`: verifies a Google OIDC ID token and returns the mapped account.
- `GET /api/projects`, `POST /api/projects`, `PUT /api/projects/:id`, `DELETE /api/projects/:id`: authenticated, owner-scoped cloud project storage.
- `POST /api/shotstack/render-test` and `GET /api/shotstack/render-test/:id`: authenticated, rate-limited Sandbox text-card test render. The test is five seconds, watermarked, and does not generate AI footage.
- `POST /api/video-jobs` and `GET /api/video-jobs/:id`: job-record API only. Video generation remains disabled until a provider is explicitly configured.

## Security controls

- Google ID tokens are verified server-side with Google's remote JWKS, issuer, audience, expiry, and allowed signing algorithms.
- Database user IDs are derived from the verified identity, never from a client-supplied user ID.
- Cloud projects and Sandbox render records are scoped to their owner.
- Express Helmet, strict CORS allowlisting, JSON body size limits, and global request rate limits are enabled.
- Sandbox render submission has an additional per-IP rate limit. Render status requests check database ownership before contacting Shotstack.
- Provider keys and database credentials belong only in Render environment secrets. Never put them in HTML, GitHub, screenshots, or chat.
- This starter is not a security-audited production platform. Review logs, backups, account controls, and provider terms before wider use.

## Database

The idempotent SQL schema is in `db/schema.sql`. On backend startup, the service reads and applies this schema using `CREATE ... IF NOT EXISTS`; existing rows are not intentionally deleted. The health endpoint reports `schema: ready` only after the schema query succeeds.

Tables include users, projects, video generation jobs, usage ledger, webhook events, and Sandbox render jobs.

Use the Neon PostgreSQL connection string as the Render secret `DATABASE_URL`. Do not paste it into GitHub or a public conversation.

## Render environment

The Render service should use the free plan unless the owner explicitly chooses otherwise.

Required Google OIDC values:

- `AUTH_MODE=oidc`
- `OIDC_ISSUER=https://accounts.google.com`
- `OIDC_AUDIENCE=<the exact Google Web Client ID used by the frontend>`
- `OIDC_JWKS_URL=https://www.googleapis.com/oauth2/v3/certs`
- `OIDC_PROVIDER=google`
- `FRONTEND_ORIGIN=https://museaishahid1-stack.github.io`

Other secrets/settings:

- `DATABASE_URL`: Neon PostgreSQL connection string.
- `SHOTSTACK_API_KEY`: Sandbox key only. Do not use a Production key for this project without explicit approval.
- `NODE_ENV=production`.

The Google Web Client ID is a public identifier, but the database URL and Shotstack key are secrets. If any secret is exposed, rotate it in its provider dashboard.

## Local development

Requires Node.js 20 or newer.

```bash
cd backend
npm install
npm test
npm start
```

The test suite includes backend authentication fail-closed checks and static frontend JavaScript/HTML-ID checks for the main pages.

## Important limitations

- No text-to-video or image-to-video AI provider is enabled.
- Shotstack Sandbox only assembles a simple text-card render and applies a watermark. Provider quotas and account restrictions apply; do not upgrade or pay unless explicitly approved.
- Render Free services may sleep after inactivity. The first request can be delayed.
- Free hosting and database limits can change. Monitor provider dashboards and never enable paid billing unintentionally.
