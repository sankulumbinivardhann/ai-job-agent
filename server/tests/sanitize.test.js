import { test } from 'node:test';
import assert from 'node:assert/strict';
import { sanitize } from '../src/middlewares/sanitize.middleware.js';

const run = (req) => {
  let called = false;
  sanitize(req, {}, () => {
    called = true;
  });
  assert.ok(called);
  return req;
};

test('removes Mongo operators, dotted keys and prototype keys recursively', () => {
  const body = JSON.parse(
    '{"role":"dev","$where":"1","nested":{"$gt":"","a.b":1,"ok":true},"list":[{"$ne":1,"keep":2}],"__proto__":{"admin":true},"constructor":1}',
  );
  const req = run({ body, params: { id: 'x', $ne: 'y' }, query: { 'a.b': 'c', page: '1' } });
  assert.deepEqual(req.body, { role: 'dev', nested: { ok: true }, list: [{ keep: 2 }] });
  assert.deepEqual(req.params, { id: 'x' });
  assert.deepEqual(req.query, { page: '1' });
  assert.equal({}.admin, undefined);
});
