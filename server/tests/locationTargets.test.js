import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  REMOTE_TARGET,
  createJobSearchTask,
  jobSearchLimits,
  missingTargets,
  searchLocationsOf,
  targetOfCall,
} from '../src/agent/jobSearch.task.js';

const search = (args) => ({ name: 'search_jobs', args: { query: 'Software Engineer', ...args } });

test('locations come from the list, with a fallback for older single-location searches', () => {
  assert.deepEqual(searchLocationsOf({ locations: ['Pune', 'Remote', 'Delhi'], location: 'x' }), ['Pune', 'Delhi']);
  assert.deepEqual(searchLocationsOf({ location: 'Bangalore' }), ['Bangalore']);
  assert.deepEqual(searchLocationsOf({ location: 'Remote' }), []);
});

test('a call is matched to its target, including common alternate city names', () => {
  const locs = ['Bangalore', 'Pune'];
  assert.equal(targetOfCall({ location: 'Bengaluru, Karnataka' }, locs), 'Bangalore');
  assert.equal(targetOfCall({ location: 'pune' }, locs), 'Pune');
  assert.equal(targetOfCall({ remoteOnly: true }, locs), REMOTE_TARGET);
  assert.equal(targetOfCall({ location: 'Remote' }, locs), REMOTE_TARGET);
  assert.equal(targetOfCall({ location: 'Chennai' }, locs), null);
  assert.equal(targetOfCall({}, locs), null);
});

test('missing targets: every location and Remote must be searched', () => {
  const locs = ['Bangalore', 'Pune'];
  assert.deepEqual(missingTargets([search({ location: 'Bangalore' })], locs), ['Pune', REMOTE_TARGET]);
  assert.deepEqual(
    missingTargets([search({ location: 'Bangalore' }), search({ location: 'Pune' }), search({ remoteOnly: true })], locs),
    [],
  );
});

test('limits grow with the number of targets, within bounds', () => {
  assert.ok(jobSearchLimits(2).maxToolCalls >= 15);
  assert.ok(jobSearchLimits(4).maxToolCalls > jobSearchLimits(2).maxToolCalls);
  assert.ok(jobSearchLimits(10).maxToolCalls <= 26);
  assert.ok(jobSearchLimits(4).timeoutMs > jobSearchLimits(2).timeoutMs);
});

test('a first round that skips a target is sent back once, then accepted', async () => {
  const task = createJobSearchTask({
    input: { role: 'Dev', locations: ['Pune'], location: 'Pune + Remote', experienceYears: 2 },
    profile: { skills: [], experienceYears: 2, pastRoles: [], summary: '' },
    emit: async () => {},
    store: { saveJobs: async () => {}, saveProgress: async () => {} },
    serverOf: () => 'job-search',
  });
  const { onModelTurn, beforeToolCall } = task.hooks;
  const onlyPune = [search({ location: 'Pune' })];

  await onModelTurn({ calls: onlyPune });
  const gate = beforeToolCall(onlyPune[0]);
  assert.equal(gate.allow, false);
  assert.match(gate.output.error, /Remote/);
  assert.equal(task.getState().rounds, 0, 'a rejected plan is not a search round');

  // Second try still incomplete: accepted (one rejection only), and it counts as round 1
  await onModelTurn({ calls: onlyPune });
  assert.equal(beforeToolCall(onlyPune[0]).allow, true);
  assert.equal(task.getState().rounds, 1);
});

test('a complete first round runs straight away', async () => {
  const task = createJobSearchTask({
    input: { role: 'Dev', locations: ['Pune', 'Delhi'], location: 'x', experienceYears: 2 },
    profile: { skills: [], experienceYears: 2, pastRoles: [], summary: '' },
    emit: async () => {},
    store: { saveJobs: async () => {}, saveProgress: async () => {} },
    serverOf: () => 'job-search',
  });
  const calls = [search({ location: 'Pune' }), search({ location: 'New Delhi' }), search({ remoteOnly: true, country: 'in' })];
  await task.hooks.onModelTurn({ calls });
  assert.ok(calls.every((c) => task.hooks.beforeToolCall(c).allow));
  assert.match(task.userPrompt, /Pune; Delhi; Remote/);
});

test('long JSearch v2 job ids (400+ chars) are accepted', async () => {
  const { parseToolJobs } = await import('../src/agent/toolResults.js');
  const job = { externalId: `jsearch:${'A'.repeat(420)}`, title: 'Dev', applyUrl: 'https://example.com/job' };
  const { jobs, invalid } = parseToolJobs([job]);
  assert.equal(invalid, 0);
  assert.equal(jobs.length, 1);
});
