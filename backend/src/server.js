import 'dotenv/config';
import express from 'express';
import helmet from 'helmet';
import cors from 'cors';
import rateLimit from 'express-rate-limit';
import { z } from 'zod';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { pool, databaseConfigured } from './store.js';
import { authStatus, authChecks, requireAuth } from './auth.js';

const app = express();
const port = Number(process.env.PORT || 3000);
const allowedOrigin = process.env.FRONTEND_ORIGIN || 'https://museaishahid1-stack.github.io';
let schemaStatus = databaseConfigured ? 'pending' : 'not_configured';

app.disable('x-powered-by');
app.use(helmet());
app.use(cors({
  origin(origin, callback) {
    if (!origin || origin === allowedOrigin) return callback(null, true);
    return callback(new Error('Origin not allowed'));
  },
  methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization']
}));
app.use(express.json({ limit: '256kb' }));
app.use(rateLimit({ windowMs: 60_000, limit: 60, standardHeaders: 'draft-7', legacyHeaders: false }));

app.get('/api/health', async (_req, res) => {
  let db = 'not_configured';
  if (databaseConfigured) {
    try { await pool.query('SELECT 1'); db = 'connected'; }
    catch (error) {
      console.error('Database health check failed:', error.code || 'NO_CODE', error.message);
      db = 'unavailable';
    }
  }
  res.json({
    ok: true,
    service: 'Shahid AI Creator Studio API',
    version: '0.1.0',
    database: db,
    schema: schemaStatus,
    auth: authStatus,
    authChecks,
    videoGeneration: 'disabled_provider_not_configured'
  });
});


// Read-only Shotstack Sandbox key check. This endpoint never renders media or uses AI credits.
app.get('/api/shotstack/status', async (_req, res) => {
  const apiKey = process.env.SHOTSTACK_API_KEY;
  if (!apiKey) {
    return res.status(503).json({ configured: false, connected: false, environment: 'sandbox' });
  }
  try {
    const response = await fetch('https://api.shotstack.io/edit/stage/models', {
      method: 'GET',
      headers: { 'Accept': 'application/json', 'x-api-key': apiKey.trim() },
      signal: AbortSignal.timeout(8000)
    });
    if (response.ok) {
      return res.json({
        configured: true,
        connected: true,
        environment: 'sandbox',
        rendering: 'not_tested',
        aiGeneration: 'disabled'
      });
    }
    if (response.status === 401 || response.status === 403) {
      return res.status(502).json({
        configured: true,
        connected: false,
        environment: 'sandbox',
        error: 'sandbox_key_rejected'
      });
    }
    return res.status(502).json({
      configured: true,
      connected: false,
      environment: 'sandbox',
      error: response.status === 429 ? 'provider_rate_limited' : 'provider_unavailable'
    });
  } catch {
    return res.status(502).json({
      configured: true,
      connected: false,
      environment: 'sandbox',
      error: 'provider_connection_failed'
    });
  }
});


// Free-only Shotstack Sandbox render: fixed 5-second text card, no AI assets or user-supplied URLs.
const sandboxRenderLimiter = rateLimit({ windowMs: 60 * 60 * 1000, limit: 5, standardHeaders: 'draft-7', legacyHeaders: false });

const sandboxTitleSchema = z.object({
  title: z.string().trim().min(1).max(80).default('Shahid AI Creator Studio'),
  aspectRatio: z.enum(['16:9', '9:16', '1:1']).default('16:9')
});

app.post('/api/shotstack/render-test', sandboxRenderLimiter, requireAuth, async (req, res) => {
  const apiKey = process.env.SHOTSTACK_API_KEY;
  if (!apiKey) return res.status(503).json({ error: 'sandbox_key_not_configured' });
  try {
    const input = sandboxTitleSchema.parse(req.body || {});
    const dimensions = input.aspectRatio === '9:16'
      ? { width: 576, height: 1024 }
      : input.aspectRatio === '1:1'
        ? { width: 720, height: 720 }
        : { width: 1024, height: 576 };
    const edit = {
      timeline: {
        background: '#101827',
        tracks: [{
          clips: [{
            asset: {
              type: 'rich-text',
              text: input.title,
              font: { family: 'Roboto', color: '#ffffff', size: 42 },
              align: { horizontal: 'center', vertical: 'middle' }
            },
            start: 0,
            length: 5,
            width: dimensions.width,
            height: dimensions.height,
            transition: { in: 'fade', out: 'fade' }
          }]
        }]
      },
      output: { format: 'mp4', size: dimensions }
    };
    const response = await fetch('https://api.shotstack.io/edit/stage/render', {
      method: 'POST',
      headers: { 'Accept': 'application/json', 'Content-Type': 'application/json', 'x-api-key': apiKey.trim() },
      body: JSON.stringify(edit),
      signal: AbortSignal.timeout(12000)
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
      return res.status(response.status === 429 ? 429 : 502).json({
        error: response.status === 403 ? 'sandbox_access_denied_check_active_credit' : 'sandbox_render_request_failed'
      });
    }
    const renderId = data?.response?.id;
    if (typeof renderId !== 'string') return res.status(502).json({ error: 'invalid_provider_response' });
    await pool.query(
      'INSERT INTO sandbox_render_jobs (owner_id, provider_render_id, status) VALUES ($1, $2, $3)',
      [req.user.id, renderId, 'queued']
    );
    return res.status(202).json({
      environment: 'sandbox',
      renderId,
      status: 'queued',
      durationSeconds: 5,
      watermark: true,
      aiGeneration: 'disabled'
    });
  } catch (error) {
    if (error instanceof z.ZodError) return res.status(400).json({ error: 'invalid_request', details: error.issues });
    return res.status(502).json({ error: 'sandbox_render_connection_failed' });
  }
});

app.get('/api/shotstack/render-test/:id', requireAuth, async (req, res) => {
  const apiKey = process.env.SHOTSTACK_API_KEY;
  const renderId = z.string().uuid().safeParse(req.params.id);
  if (!renderId.success) return res.status(400).json({ error: 'invalid_render_id' });
  if (!apiKey) return res.status(503).json({ error: 'sandbox_key_not_configured' });
  try {
    const ownedRender = await pool.query(
      'SELECT id FROM sandbox_render_jobs WHERE provider_render_id = $1 AND owner_id = $2',
      [renderId.data, req.user.id]
    );
    if (!ownedRender.rowCount) return res.status(404).json({ error: 'render_not_found' });
    const response = await fetch(`https://api.shotstack.io/edit/stage/render/${renderId.data}?data=false`, {
      headers: { 'Accept': 'application/json', 'x-api-key': apiKey.trim() },
      signal: AbortSignal.timeout(8000)
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) return res.status(502).json({ error: 'sandbox_status_check_failed' });
    const result = data?.response || {};
    if (typeof result.status === 'string') {
      await pool.query(
        'UPDATE sandbox_render_jobs SET status = $1, updated_at = now() WHERE provider_render_id = $2 AND owner_id = $3',
        [result.status, renderId.data, req.user.id]
      );
    }
    return res.json({
      environment: 'sandbox',
      renderId: result.id,
      status: result.status,
      url: result.status === 'done' && typeof result.url === 'string' ? result.url : undefined,
      error: result.status === 'failed' ? (result.error || 'render_failed') : undefined,
      watermark: true
    });
  } catch {
    return res.status(502).json({ error: 'sandbox_status_connection_failed' });
  }
});


// Return the verified identity for the currently signed-in user.
app.get('/api/auth/me', requireAuth, (req, res) => {
  res.json({ user: { id: req.user.id, email: req.user.email || null } });
});

// Private routes require a verified OIDC token. The middleware fails closed until configured.

const projectSchema = z.object({
  name: z.string().trim().min(1).max(120),
  description: z.string().max(200000).optional().default('{}')
});

app.post('/api/projects', requireAuth, async (req, res, next) => {
  try {
    const input = projectSchema.parse(req.body);
    const result = await pool.query(
      'INSERT INTO projects (owner_id, name, description) VALUES ($1, $2, $3) RETURNING id, name, description, created_at',
      [req.user.id, input.name, input.description]
    );
    res.status(201).json({ project: result.rows[0] });
  } catch (error) { next(error); }
});

app.get('/api/projects', requireAuth, async (req, res, next) => {
  try {
    const result = await pool.query(
      'SELECT id, name, description, created_at, updated_at FROM projects WHERE owner_id = $1 ORDER BY updated_at DESC LIMIT 100',
      [req.user.id]
    );
    res.json({ projects: result.rows });
  } catch (error) { next(error); }
});

const projectIdSchema = z.string().uuid();

app.put('/api/projects/:id', requireAuth, async (req, res, next) => {
  try {
    const id = projectIdSchema.parse(req.params.id);
    const input = projectSchema.parse(req.body);
    const result = await pool.query(
      'UPDATE projects SET name = $1, description = $2, updated_at = now() WHERE id = $3 AND owner_id = $4 RETURNING id, name, description, created_at, updated_at',
      [input.name, input.description, id, req.user.id]
    );
    if (!result.rowCount) return res.status(404).json({ error: 'project_not_found' });
    res.json({ project: result.rows[0] });
  } catch (error) { next(error); }
});

app.delete('/api/projects/:id', requireAuth, async (req, res, next) => {
  try {
    const id = projectIdSchema.parse(req.params.id);
    const result = await pool.query(
      'DELETE FROM projects WHERE id = $1 AND owner_id = $2 RETURNING id',
      [id, req.user.id]
    );
    if (!result.rowCount) return res.status(404).json({ error: 'project_not_found' });
    res.json({ deleted: true, id: result.rows[0].id });
  } catch (error) { next(error); }
});

const jobSchema = z.object({
  projectId: z.string().uuid().optional(),
  mode: z.enum(['text_to_video', 'image_to_video']),
  prompt: z.string().trim().min(5).max(10000),
  aspectRatio: z.enum(['16:9', '9:16', '1:1']).default('16:9'),
  durationSeconds: z.number().int().min(1).max(30)
});

app.post('/api/video-jobs', requireAuth, async (req, res, next) => {
  try {
    const input = jobSchema.parse(req.body);
    if (!databaseConfigured) return res.status(503).json({ error: 'database_not_configured' });
    const result = await pool.query(
      'INSERT INTO video_generation_jobs (owner_id, project_id, mode, prompt, aspect_ratio, duration_seconds, status, provider) VALUES ($1,$2,$3,$4,$5,$6,$7,$8) RETURNING id,status,created_at',
      [req.user.id, input.projectId || null, input.mode, input.prompt, input.aspectRatio, input.durationSeconds, 'queued', 'disabled']
    );
    res.status(202).json({
      job: result.rows[0],
      message: 'Job record created. Video rendering is disabled until a provider is explicitly configured.'
    });
  } catch (error) { next(error); }
});

app.get('/api/video-jobs/:id', requireAuth, async (req, res, next) => {
  try {
    const id = z.string().uuid().parse(req.params.id);
    const result = await pool.query(
      'SELECT id, mode, status, provider, error_code, created_at, updated_at FROM video_generation_jobs WHERE id = $1 AND owner_id = $2',
      [id, req.user.id]
    );
    if (!result.rowCount) return res.status(404).json({ error: 'job_not_found' });
    res.json({ job: result.rows[0] });
  } catch (error) { next(error); }
});

app.use((error, _req, res, _next) => {
  if (error instanceof z.ZodError) return res.status(400).json({ error: 'invalid_request', details: error.issues });
  if (error.message === 'Origin not allowed') return res.status(403).json({ error: 'origin_not_allowed' });
  console.error('API error:', error.message);
  res.status(500).json({ error: 'internal_server_error' });
});

// Apply the idempotent SQL schema from the repository during deployment.
// Every statement uses IF NOT EXISTS, so existing tables and data are preserved.
async function start() {
  if (databaseConfigured) {
    try {
      const schemaPath = fileURLToPath(new URL('../db/schema.sql', import.meta.url));
      const schemaSql = await readFile(schemaPath, 'utf8');
      await pool.query(schemaSql);
      schemaStatus = 'ready';
      console.log('Database schema applied or already up to date.');
    } catch (error) {
      schemaStatus = 'failed';
      console.error('Database schema setup failed:', error.code || 'NO_CODE', error.message);
    }
  }
  app.listen(port, () => console.log(`Shahid AI API listening on ${port}`));
}

if (process.env.NODE_ENV !== 'test') {
  start();
}

export default app;
