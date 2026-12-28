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
