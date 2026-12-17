import { test } from 'node:test';
import assert from 'node:assert/strict';
import { encrypt, decrypt } from '../src/utils/crypto.js';

test('round-trips a token and never stores it in clear text', () => {
  const token = 'ya29.example-access-token';
  const stored = encrypt(token);
  assert.ok(!stored.includes(token));
  assert.equal(decrypt(stored), token);
});

test('uses a fresh IV for every encryption', () => {
  assert.notEqual(encrypt('same'), encrypt('same'));
});

test('rejects tampered or malformed values', () => {
  const [v, iv, tag] = encrypt('secret').split('.');
  assert.throws(() => decrypt([v, iv, tag, Buffer.from('forged').toString('base64url')].join('.')));
  assert.throws(() => decrypt('not-encrypted'));
  assert.throws(() => decrypt(`v2.${iv}.${tag}.abc`));
});
