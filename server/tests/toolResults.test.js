import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseToolJobs } from '../src/agent/toolResults.js';

const job = (over = {}) => ({
  externalId: 'jsearch:1',
  title: 'Backend Engineer',
  company: 'Acme',
  applyUrl: 'https://example.com/apply',
  location: 'Pune',
  ...over,
});

test('drops jobs with unsafe or missing links and missing ids', () => {
  const { jobs, invalid } = parseToolJobs([
    job(),
    job({ externalId: 'a', applyUrl: 'javascript:alert(1)' }),
    job({ externalId: 'b', applyUrl: 'data:text/html,<script>1</script>' }),
    job({ externalId: '' }),
    job({ externalId: 'c', title: '   ' }),
    null,
  ]);
  assert.equal(jobs.length, 1);
  assert.equal(invalid, 5);
});

test('cleans optional fields instead of rejecting the job', () => {
  const [parsed] = parseToolJobs([
    job({ companyLogo: 'javascript:alert(1)', postedAt: 'yesterday', isRemote: 'yes', description: 'x'.repeat(9000), source: 'bad' }),
  ]).jobs;
  assert.equal(parsed.companyLogo, null);
  assert.equal(parsed.postedAt, null);
  assert.equal(parsed.isRemote, false);
  assert.equal(parsed.description.length, 5000);
  assert.deepEqual(parsed.source, { name: 'Unknown', domain: null });
  assert.equal(parsed.dedupeKey, 'jsearch:1');
});

test('ignores a non-array tool result', () => {
  assert.deepEqual(parseToolJobs({ jobs: 'nope' }), { jobs: [], invalid: 0 });
});
