import { test } from 'node:test';
import assert from 'node:assert/strict';
import { startSearchSchema } from '../src/validators/search.validator.js';
import { updateSavedJobSchema, saveJobSchema } from '../src/validators/savedJob.validator.js';
import { updateCoverLetterSchema, docsConnectQuerySchema } from '../src/validators/coverLetter.validator.js';
import { idParams } from '../src/validators/common.validator.js';

test('search input is strict and bounded', () => {
  assert.ok(startSearchSchema.body.safeParse({ role: 'Node.js Developer', location: 'Pune', experienceYears: '4' }).success);
  assert.ok(!startSearchSchema.body.safeParse({ role: 'Dev', location: 'Pune', experienceYears: 4, admin: true }).success);
  assert.ok(!startSearchSchema.body.safeParse({ role: 'x'.repeat(101), location: 'Pune', experienceYears: 4 }).success);
  assert.ok(!startSearchSchema.body.safeParse({ role: 'Dev', location: 'Pune', experienceYears: 99 }).success);
});

test('ObjectIds are validated', () => {
  assert.ok(idParams.safeParse({ id: '507f1f77bcf86cd799439011' }).success);
  assert.ok(!idParams.safeParse({ id: '507f1f77bcf86cd79943901' }).success);
  assert.ok(!idParams.safeParse({ id: { $ne: null } }).success);
});

test('saved job updates allow only status and notes', () => {
  const body = updateSavedJobSchema.body;
  assert.ok(body.safeParse({ status: 'interview' }).success);
  assert.ok(!body.safeParse({}).success);
  assert.ok(!body.safeParse({ status: 'hired' }).success);
  assert.ok(!body.safeParse({ notes: 'x', user: 'someone-else' }).success);
  assert.ok(!saveJobSchema.body.safeParse({ jobId: '507f1f77bcf86cd799439011', appliedAt: '2020' }).success);
});

test('cover letter edits are bounded and the Docs return target is an id only', () => {
  assert.ok(!updateCoverLetterSchema.body.safeParse({ content: '   ' }).success);
  assert.ok(!updateCoverLetterSchema.body.safeParse({ content: 'x'.repeat(10001) }).success);
  assert.ok(!updateCoverLetterSchema.body.safeParse({ content: 'Hi', googleDocUrl: 'https://evil.test' }).success);
  assert.ok(!docsConnectQuerySchema.safeParse({ letter: '//evil.test' }).success);
});
