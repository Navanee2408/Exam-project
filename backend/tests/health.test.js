import assert from 'node:assert/strict';
import http from 'node:http';
import { after, before, describe, it } from 'node:test';
import app from '../src/app.js';

let server;
let baseUrl;

describe('TCE Exam Portal Backend API', () => {
  before(
    () =>
      new Promise((resolve) => {
        server = http.createServer(app);
        server.listen(0, '127.0.0.1', () => {
          const { port } = server.address();
          baseUrl = `http://127.0.0.1:${port}`;
          resolve();
        });
      })
  );

  after(
    () =>
      new Promise((resolve) => {
        server.close(resolve);
      })
  );

  it('GET /api/health returns 200 and expected status payload', async () => {
    const res = await fetch(`${baseUrl}/api/health`);
    assert.equal(res.status, 200);
    const body = await res.json();
    assert.equal(body.success, true);
    assert.equal(body.message, 'TCE Exam Portal API is running');
    assert.ok(['ok', 'degraded'].includes(body.status));
    assert.equal(typeof body.database?.status, 'string');
    assert.equal(typeof body.database?.ready, 'boolean');
    assert.equal(typeof body.uptimeSeconds, 'number');
    assert.equal(typeof body.timestamp, 'string');
  });

  it('GET /api/non-existent returns 404 JSON error', async () => {
    const res = await fetch(`${baseUrl}/api/non-existent`);
    assert.equal(res.status, 404);
    const body = await res.json();
    assert.equal(body.success, false);
    assert.match(body.message, /Route not found/);
  });

  it('Allows CORS headers for http://localhost:5173 and https://tceexamportal.vercel.app', async () => {
    for (const origin of ['http://localhost:5173', 'https://tceexamportal.vercel.app']) {
      const res = await fetch(`${baseUrl}/api/health`, {
        headers: { Origin: origin },
      });
      assert.equal(res.status, 200);
      assert.equal(res.headers.get('access-control-allow-origin'), origin);
    }
  });
});
