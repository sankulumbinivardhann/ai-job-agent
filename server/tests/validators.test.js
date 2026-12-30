import { test } from 'node:test';
import assert from 'node:assert/strict';
import { startSearchSchema } from '../src/validators/search.validator.js';
import { updateSavedJobSchema, saveJobSchema } from '../src/validators/savedJob.validator.js';
import { updateCoverLetterSchema, docsConnectQuerySchema } from '../src/validators/coverLetter.validator.js';
import { idParams } from '../src/validators/common.validator.js';

test('search input is strict and bounded', () => {
  const body = startSearchSchema.body;
  assert.ok(body.safeParse({ role: 'Node.js Developer', locations: ['Pune'], experienceYears: '4' }).success);
  assert.ok(!body.safeParse({ role: 'Dev', locations: ['Pune'], experienceYears: 4, admin: true }).success);
  assert.ok(!body.safeParse({ role: 'x'.repeat(101), locations: ['Pune'], experienceYears: 4 }).success);
  assert.ok(!body.safeParse({ role: 'Dev', locations: ['Pune'], experienceYears: 99 }).success);
  assert.ok(!body.safeParse({ role: 'Dev', location: 'Pune', experienceYears: 4 }).success, 'old single-location shape');
});

test('search locations: 1-3 places, Remote and duplicates dropped', () => {
  const parse = (locations) => startSearchSchema.body.safeParse({ role: 'Dev', locations, experienceYears: 2 });
  assert.deepEqual(parse(['Bangalore', 'pune', 'Pune', 'Remote']).data.locations, ['Bangalore', 'pune']);
  assert.deepEqual(parse(['Remote', 'Pune', 'Chennai', 'Delhi']).data.locations, ['Pune', 'Chennai', 'Delhi']);
  assert.ok(!parse([]).success);
  assert.ok(!parse(['Remote']).success, 'remote alone: a real place is required');
  assert.ok(!parse(['Pune', 'Chennai', 'Delhi', 'Mumbai']).success, 'more than 3');
  assert.ok(!parse(['x'.repeat(51)]).success);
  assert.ok(!parse('Pune').success, 'must be a list');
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
