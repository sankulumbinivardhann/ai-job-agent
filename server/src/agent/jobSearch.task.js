// Job search task: goal + context + limits + hooks for the generic agent runner.
//
// The after-tool hook turns each raw search_jobs result into:
//   new jobs only (seen-in-this-run removed) → scored (matcher) → saved (store.saveJobs)
// and gives Gemini a short summary instead of the raw job list.
import { JOB_SEARCH_MAX_ROUNDS, JOB_SEARCH_SYSTEM, JOB_SEARCH_TARGET_STRONG, wrapUntrusted } from './prompts.js';
import { scoreJobs, STRONG_MATCH_SCORE } from '../services/matcher.service.js';
import { parseToolJobs } from './toolResults.js';

export const JOB_SEARCH_LIMITS = { maxToolCalls: 15, timeoutMs: 120_000, maxTurns: JOB_SEARCH_MAX_ROUNDS + 3 };

const SEARCH_TOOL = 'search_jobs';
const DETAILS_TOOL = 'get_job_details';
const ALLOWED_TOOLS = new Set([SEARCH_TOOL, DETAILS_TOOL]);

const plural = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

/**
 * @param {object} p
 * @param {{ role, location, experienceYears }} p.input
 * @param {object} p.profile           resume profile (untrusted, from MongoDB)
 * @param {(type, message, meta) => Promise<void>} p.emit   records + streams a feed step
 * @param {{ saveJobs(jobs): Promise<void>, saveProgress(fields): Promise<void> }} p.store
 * @param {(toolName) => string|null} p.serverOf   MCP server name for a tool (for event meta)
 */
export function createJobSearchTask({ input, profile, emit, store, serverOf }) {
  const seenIds = new Set();
  const seenKeys = new Set();
  const missingSkillCounts = new Map();
  const state = {
    rounds: 0,
    queriesUsed: [],
    stats: { found: 0, duplicatesRemoved: 0, scored: 0, strongMatches: 0 },
  };

  const userPrompt = [
    'Find job openings for this candidate.',
    '',
    `Target role: ${input.role}`,
    `Location: ${input.location}`,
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
    const searches = calls.filter((c) => c.name === SEARCH_TOOL);
    if (!searches.length) return {};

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
    const where = call.args?.location ? ` in ${call.args.location}` : '';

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
    limits: JOB_SEARCH_LIMITS,
    hooks: { onModelTurn, beforeToolCall, afterToolCall },
    getState: () => state,
  };
}
