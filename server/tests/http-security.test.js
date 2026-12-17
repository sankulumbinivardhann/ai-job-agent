// HTTP-level checks of security middleware, without a database.
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import { originCheck } from '../src/middlewares/csrf.middleware.js';
import { uploadResumeFile } from '../src/middlewares/upload.middleware.js';
import { isAuthenticated } from '../src/middlewares/auth.middleware.js';
import { errorHandler } from '../src/middlewares/error.middleware.js';

const app = express();
app.post('/upload', uploadResumeFile, (req, res) => res.json({ size: req.file.size }));
app.post('/mutate', originCheck, (_req, res) => res.json({ ok: true }));
app.get('/private', (req, _res, next) => { req.isAuthenticated = () => false; next(); }, isAuthenticated, (_req, res) => res.json({}));
app.use(errorHandler);
const server = app.listen(0);
const base = `http://127.0.0.1:${server.address().port}`;
after(() => server.close());

const upload = (bytes, { type = 'application/pdf', name = 'cv.pdf', field = 'resume' } = {}) => {
  const form = new FormData();
  form.append(field, new Blob([bytes], { type }), name);
  return fetch(`${base}/upload`, { method: 'POST', body: form });
};

test('accepts a real PDF', async () => {
  const res = await upload(Buffer.from('%PDF-1.7\nhello'));
  assert.equal(res.status, 200);
});

test('rejects a non-PDF disguised as a PDF (magic bytes)', async () => {
  const res = await upload(Buffer.from('<html><script>alert(1)</script>'));
  assert.equal(res.status, 400);
  assert.equal((await res.json()).error.code, 'INVALID_FILE_TYPE');
});

test('rejects other file types and files over 5 MB', async () => {
  assert.equal((await upload(Buffer.from('%PDF-1.7'), { type: 'image/png', name: 'cv.png' })).status, 400);
  const big = Buffer.alloc(5 * 1024 * 1024 + 1, 0x20);
  big.write('%PDF-');
  const res = await upload(big);
  assert.equal(res.status, 400);
  assert.match((await res.json()).error.message, /5 MB/);
});

test('state-changing requests from other origins are refused', async () => {
  const evil = await fetch(`${base}/mutate`, { method: 'POST', headers: { origin: 'https://evil.test' } });
  assert.equal(evil.status, 403);
  const none = await fetch(`${base}/mutate`, { method: 'POST' });
  assert.equal(none.status, 403);
  const ok = await fetch(`${base}/mutate`, { method: 'POST', headers: { origin: 'http://localhost:5173' } });
  assert.equal(ok.status, 200);
  const viaReferer = await fetch(`${base}/mutate`, { method: 'POST', headers: { referer: 'http://localhost:5173/dashboard' } });
  assert.equal(viaReferer.status, 200);
});

test('signed-out requests get 401 JSON', async () => {
  const res = await fetch(`${base}/private`);
  assert.equal(res.status, 401);
  assert.equal((await res.json()).error.code, 'UNAUTHORIZED');
});
