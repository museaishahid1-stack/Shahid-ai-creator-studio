import test from 'node:test';
import assert from 'node:assert/strict';
import app from '../src/server.js';

test('health endpoint reports API and disabled integrations', async () => {
  const server = app.listen(0);
  await new Promise(resolve => server.once('listening', resolve));
  try {
    const response = await fetch(`http://127.0.0.1:${server.address().port}/api/health`);
    assert.equal(response.status, 200);
    const data = await response.json();
    assert.equal(data.ok, true);
    assert.equal(data.videoGeneration, 'disabled_provider_not_configured');
  } finally {
    await new Promise(resolve => server.close(resolve));
  }
});

test('private project routes fail closed without authentication', async () => {
  const server = app.listen(0);
  await new Promise(resolve => server.once('listening', resolve));
  try {
    const response = await fetch(`http://127.0.0.1:${server.address().port}/api/projects`);
    assert.equal(response.status, 503);
    assert.equal((await response.json()).error, 'authentication_not_configured');
  } finally {
    await new Promise(resolve => server.close(resolve));
  }
});

test('cloud project mutation and sandbox render routes require authentication', async () => {
  const server = app.listen(0);
  await new Promise(resolve => server.once('listening', resolve));
  try {
    const base = `http://127.0.0.1:${server.address().port}`;
    const projectId = '00000000-0000-4000-8000-000000000001';
    const requests = [
      ['POST', '/api/shotstack/render-test'],
      ['GET', `/api/shotstack/render-test/${projectId}`],
      ['PUT', `/api/projects/${projectId}`],
      ['DELETE', `/api/projects/${projectId}`]
    ];
    for (const [method, path] of requests) {
      const response = await fetch(base + path, {
        method,
        headers: method === 'POST' || method === 'PUT' ? { 'Content-Type': 'application/json' } : {},
        body: method === 'POST' || method === 'PUT' ? '{}' : undefined
      });
      assert.equal(response.status, 503, `${method} ${path} must fail closed`);
      assert.equal((await response.json()).error, 'authentication_not_configured');
    }
  } finally {
    await new Promise(resolve => server.close(resolve));
  }
});
