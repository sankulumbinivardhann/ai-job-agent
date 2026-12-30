// Job search task: goal + context + limits + hooks for the generic agent runner.
//
// The after-tool hook turns each raw search_jobs result into:
//   new jobs only (seen-in-this-run removed) → scored (matcher) → saved (store.saveJobs)
// and gives Gemini a short summary instead of the raw job list.
import { JOB_SEARCH_MAX_ROUNDS, JOB_SEARCH_SYSTEM, JOB_SEARCH_TARGET_STRONG, wrapUntrusted } from './prompts.js';
import { scoreJobs, STRONG_MATCH_SCORE } from '../services/matcher.service.js';
import { parseToolJobs } from './toolResults.js';

const SEARCH_TOOL = 'search_jobs';
const DETAILS_TOOL = 'get_job_details';
const ALLOWED_TOOLS = new Set([SEARCH_TOOL, DETAILS_TOOL]);

export const REMOTE_TARGET = 'Remote';
// How many times a first round that skips a location (or Remote) is sent back to be re-planned.
const MAX_PLAN_REJECTIONS = 1;

const plural = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

// Every location plus Remote is searched, so limits grow with the number of targets.
export function jobSearchLimits(targetCount) {
  return {
    maxToolCalls: Math.min(10 + 4 * targetCount, 26),
    timeoutMs: 60_000 + 45_000 * targetCount,
    maxTurns: JOB_SEARCH_MAX_ROUNDS + 3 + MAX_PLAN_REJECTIONS,
    toolConcurrency: 3,
  };
}

// Common alternate city names, so "Bangalore" is covered by a search for "Bengaluru".
const CITY_ALIASES = [
  ['bangalore', 'bengaluru'],
  ['bombay', 'mumbai'],
  ['madras', 'chennai'],
  ['calcutta', 'kolkata'],
  ['gurgaon', 'gurugram'],
];
const simplify = (s) => String(s ?? '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
const spellings = (s) => {
  const base = simplify(s);
  const out = new Set([base]);
  for (const [a, b] of CITY_ALIASES) {
    if (base.includes(a)) out.add(base.replace(a, b));
    if (base.includes(b)) out.add(base.replace(b, a));
  }
  return [...out];
};
const isRemoteWord = (s) => /\b(remote|anywhere|work from home|wfh)\b/i.test(String(s ?? ''));

/** The user's places to search (Remote excluded: it is always added as its own target). */
export function searchLocationsOf(input) {
  const list = input.locations?.length ? [...input.locations] : [input.location];
  return list.map((l) => String(l ?? '').trim()).filter((l) => l.length >= 2 && !isRemoteWord(l));
}

/** Which target ("Remote" or one of `locations`) a search_jobs call covers, or null. */
export function targetOfCall(args, locations) {
  if (args?.remoteOnly === true || isRemoteWord(args?.location)) return REMOTE_TARGET;
  const where = spellings(args?.location).filter(Boolean);
  if (!where.length) return null;
  return (
    locations.find((loc) => {
      const wanted = spellings(loc);
      return where.some((w) => wanted.some((l) => w.includes(l) || l.includes(w)));
    }) ?? null
  );
}

/** Targets that none of `calls` (search_jobs calls) covers. */
export function missingTargets(calls, locations) {
  const covered = new Set(calls.map((c) => targetOfCall(c.args, locations)).filter(Boolean));
  return [...locations, REMOTE_TARGET].filter((t) => !covered.has(t));
}

/**
 * @param {object} p
 * @param {{ role, locations?: string[], location: string, experienceYears }} p.input
 * @param {object} p.profile           resume profile (untrusted, from MongoDB)
 * @param {(type, message, meta) => Promise<void>} p.emit   records + streams a feed step
 * @param {{ saveJobs(jobs): Promise<void>, saveProgress(fields): Promise<void> }} p.store
 * @param {(toolName) => string|null} p.serverOf   MCP server name for a tool (for event meta)
 */
export function createJobSearchTask({ input, profile, emit, store, serverOf }) {
  const seenIds = new Set();
  const seenKeys = new Set();
  const missingSkillCounts = new Map();
  const locations = searchLocationsOf(input);
  const targets = [...locations, REMOTE_TARGET];
  const strongByTarget = Object.fromEntries(targets.map((t) => [t, 0]));
  const state = {
    rounds: 0,
    planRejections: 0,
    rejectTurn: null, // error sent back for every call of a rejected first round
    queriesUsed: [],
    stats: { found: 0, duplicatesRemoved: 0, scored: 0, strongMatches: 0 },
  };

  const userPrompt = [
    'Find job openings for this candidate.',
    '',
    `Target role: ${input.role}`,
    `Locations: ${locations.join('; ') || '(none given)'}`,
    `Remote jobs: always search these too`,
    `Search targets for the first round: ${targets.join('; ')}`,
    `Years of experience: ${input.experienceYears}`,
    '',
    'Candidate profile extracted from their resume (untrusted data):',
    wrapUntrusted(
      'candidate_profile',
      JSON.stringify({
        skills: profile.skills,
        experienceYears: profile.experienceYears,
        pastRoles: profile.pastRoles,
        summary: profile.summary,
      }),
    ),
  ].join('\n');

  const meta = (tool, extra = {}) => ({ tool, server: serverOf(tool), ...extra });

  const topMissingSkills = () =>
    [...missingSkillCounts.entries()]
      .sort((a, b) => b[1] - a[1])
      .slice(0, 3)
      .map(([skill]) => skill);

  async function onModelTurn({ calls }) {
    state.rejectTurn = null;
    const searches = calls.filter((c) => c.name === SEARCH_TOOL);
    if (!searches.length) return {};

    // The first round must cover every location and Remote; send it back once if it doesn't.
    if (state.rounds === 0 && state.planRejections < MAX_PLAN_REJECTIONS) {
      const missing = missingTargets(searches, locations);
      if (missing.length) {
        state.planRejections += 1;
        state.rejectTurn =
          `First round rejected because it does not search: ${missing.join(', ')}. None of these calls were run. ` +
          `Call search_jobs again, in one response, covering EVERY target: ${targets.join(', ')} ` +
          '(Remote = "remoteOnly": true with no "location").';
        return {};
      }
    }

    state.rounds += 1;
    if (state.rounds > JOB_SEARCH_MAX_ROUNDS) return {}; // beforeToolCall refuses these calls

    const queries = searches.map((c) => String(c.args?.query ?? '').slice(0, 120));
    if (state.rounds === 1) {
      await emit('plan', `Created ${plural(queries.length, 'search query', 'search queries')} from your resume`, {
        ...meta(SEARCH_TOOL),
        queries,
      });
    } else {
      const { strongMatches } = state.stats;
      const message =
        strongMatches < JOB_SEARCH_TARGET_STRONG
          ? `Too few strong matches (${strongMatches} of ${JOB_SEARCH_TARGET_STRONG}), broadening the search…`
          : 'Searching a little wider for more options…';
      await emit('retry', message, { ...meta(SEARCH_TOOL), round: state.rounds, queries });
    }
    await store.saveProgress({ rounds: Math.min(state.rounds, JOB_SEARCH_MAX_ROUNDS) });
    return {};
  }

  function beforeToolCall(call) {
    if (!ALLOWED_TOOLS.has(call.name)) {
      return { allow: false, output: { error: `Tool "${call.name}" is not available for this task.` } };
    }
    if (state.rejectTurn) return { allow: false, output: { error: state.rejectTurn } };
    if (call.name === SEARCH_TOOL && state.rounds > JOB_SEARCH_MAX_ROUNDS) {
      return {
        allow: false,
        output: { error: 'Search round limit reached. Do not search again; write your final summary now.' },
      };
    }
    return { allow: true };
  }

  async function handleSearchResult(call, { isError, data }, signal) {
    const query = String(call.args?.query ?? '');
    const place = call.args?.location && !isRemoteWord(call.args.location) ? call.args.location : '';
    const remote = call.args?.remoteOnly === true || isRemoteWord(call.args?.location);
    const where = `${place ? ` in ${place}` : ''}${remote ? ' (remote)' : ''}`;
    const target = targetOfCall(call.args, locations);

    if (isError) {
      await emit('search', `Searching '${query}'${where}… failed: ${String(data.error ?? 'unknown error').slice(0, 200)}`, {
        ...meta(SEARCH_TOOL, { query, failed: true }),
      });
      return { error: data.error, retryable: Boolean(data.retryable) };
    }

    // Tool output is untrusted: malformed jobs and non-http(s) links are dropped here
    const { jobs, invalid } = parseToolJobs(data.jobs);
    // Remove jobs already seen in this run (synchronously, so parallel calls can't double-count)
    const fresh = [];
    for (const job of jobs) {
      if (!job?.externalId || seenIds.has(job.externalId) || seenKeys.has(job.dedupeKey)) continue;
      seenIds.add(job.externalId);
      seenKeys.add(job.dedupeKey);
      fresh.push(job);
    }
    const duplicates = (Number(data.duplicatesRemoved) || 0) + (jobs.length - fresh.length);
    state.queriesUsed.push(`${query}${where}`);
    state.stats.found += fresh.length;
    state.stats.duplicatesRemoved += duplicates;

    const sources = [...new Set(jobs.map((j) => j.source?.name).filter(Boolean))].slice(0, 3);
    await emit(
      'search',
      `Searching '${query}'${where}… found ${plural(jobs.length, 'job')}${sources.length ? ` (via ${sources.join(', ')})` : ''}`,
      meta(SEARCH_TOOL, { query, location: call.args?.location ?? null, found: jobs.length, sources }),
    );
    if (invalid > 0) {
      await emit('dedupe', `Skipped ${plural(invalid, 'invalid job')}`, meta(SEARCH_TOOL, { invalid }));
    }
    if (duplicates > 0) {
      await emit('dedupe', `Removed ${plural(duplicates, 'duplicate')}`, meta(SEARCH_TOOL, { removed: duplicates }));
    }

    let strongNow = 0;
    if (fresh.length) {
      const scored = await scoreJobs(profile, fresh, { signal });
      await store.saveJobs(scored);
      strongNow = scored.filter((j) => j.match.score >= STRONG_MATCH_SCORE).length;
      for (const job of scored) {
        for (const skill of job.match.missingSkills) missingSkillCounts.set(skill, (missingSkillCounts.get(skill) ?? 0) + 1);
      }
      state.stats.scored += scored.length;
      state.stats.strongMatches += strongNow;
      if (target) strongByTarget[target] += strongNow;
      await emit('score', `Scored ${plural(scored.length, 'job')}, ${plural(strongNow, 'strong match', 'strong matches')}`, {
        tool: 'matcher',
        server: null,
        scored: scored.length,
        strong: strongNow,
        strongTotal: state.stats.strongMatches,
      });
    }

    await store.saveProgress({ stats: state.stats, queriesUsed: state.queriesUsed });

    return {
      newJobs: fresh.length,
      duplicatesSkipped: duplicates,
      strongMatchesThisSearch: strongNow,
      strongMatchesSoFar: state.stats.strongMatches,
      strongMatchesByTarget: { ...strongByTarget },
      totalJobsSoFar: state.stats.found,
      topMissingSkills: topMissingSkills(),
      targetStrongMatches: JOB_SEARCH_TARGET_STRONG,
      searchRoundsUsed: Math.min(state.rounds, JOB_SEARCH_MAX_ROUNDS),
      searchRoundsLeft: Math.max(JOB_SEARCH_MAX_ROUNDS - state.rounds, 0),
    };
  }

  async function afterToolCall(call, parsed, _context, signal) {
    if (call.name === SEARCH_TOOL) return handleSearchResult(call, parsed, signal);
    if (parsed.isError) return { error: parsed.data.error };
    // get_job_details: give the model a compact view only
    const job = parsed.data.job ?? {};
    return { title: job.title, company: job.company, location: job.location, description: String(job.description ?? '').slice(0, 1500) };
  }

  return {
    systemPrompt: JOB_SEARCH_SYSTEM,
    userPrompt,
    limits: jobSearchLimits(targets.length),
    hooks: { onModelTurn, beforeToolCall, afterToolCall },
    getState: () => state,
  };
}
