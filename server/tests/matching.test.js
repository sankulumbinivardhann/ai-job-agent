import { test } from 'node:test';
import assert from 'node:assert/strict';
import { keywordMatch } from '../src/services/matcher.service.js';
import { dedupeJobs, makeDedupeKey } from '../src/mcp-servers/job-search/adapters/normalize.js';

test('the same job on two boards gets the same dedupe key', () => {
  const a = makeDedupeKey({ company: 'Acme Technologies Pvt. Ltd.', title: 'Senior Node.js Developer', location: 'Pune, IN' });
  const b = makeDedupeKey({ company: 'ACME Technologies', title: 'Senior  Node.js developer', location: 'pune, in' });
  assert.equal(a, b);
  const { jobs, duplicatesRemoved } = dedupeJobs([{ dedupeKey: a }, { dedupeKey: b }, { dedupeKey: 'other' }]);
  assert.equal(jobs.length, 2);
  assert.equal(duplicatesRemoved, 1);
});

test('keyword fallback matches whole skills only and caps the score', () => {
  const profile = { skills: ['Java', 'React', 'SQL'] };
  const result = keywordMatch(profile, { title: 'Frontend Engineer', description: 'We use JavaScript and React with PostgreSQL.' });
  assert.deepEqual(result.matchedSkills, ['React']);
  assert.equal(result.method, 'keyword');
  assert.ok(result.score <= 80);
});
