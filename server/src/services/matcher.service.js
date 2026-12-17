// Scores jobs against the resume profile with Gemini structured output (zod-validated).
// Batches of ~5 jobs per call. If AI scoring fails for a batch, a keyword-overlap score
// is used instead so the run can continue.
import { z } from 'zod';
import { generateStructured } from './gemini.service.js';
import { MATCHER_SYSTEM, wrapUntrusted } from '../agent/prompts.js';
import { logger } from '../utils/logger.js';

const BATCH_SIZE = 5;
const BATCH_CONCURRENCY = 2;
export const STRONG_MATCH_SCORE = 70;

const scoreOutputSchema = z.object({
  results: z.array(
    z.object({
      index: z.number().int(),
      score: z.number(),
      matchedSkills: z.array(z.string()),
      missingSkills: z.array(z.string()),
      reason: z.string(),
      summary: z.array(z.string()),
    }),
  ),
});

const clip = (s, n) => {
  const t = String(s ?? '').replace(/\s+/g, ' ').trim();
  return t.length > n ? `${t.slice(0, n - 1)}…` : t;
};
const clipList = (list, max, len) => [...new Set((list ?? []).map((s) => clip(s, len)).filter(Boolean))].slice(0, max);

function profileBlock(profile) {
  return wrapUntrusted(
    'candidate_profile',
    JSON.stringify({
      skills: profile.skills,
      experienceYears: profile.experienceYears,
      pastRoles: profile.pastRoles,
      education: profile.education,
      summary: profile.summary,
    }),
  );
}

function jobsBlock(jobs) {
  return wrapUntrusted(
    'jobs',
    JSON.stringify(
      jobs.map((job, index) => ({
        index,
        title: job.title,
        company: job.company,
        location: job.location,
        remote: job.isRemote,
        description: job.description,
      })),
    ),
  );
}

// Fallback: share of the candidate's skills mentioned in the job text.
export function keywordMatch(profile, job) {
  const text = `${job.title} ${job.description}`.toLowerCase();
  const escape = (s) => s.toLowerCase().replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const matched = profile.skills.filter((skill) => new RegExp(`(^|[^a-z0-9])${escape(skill)}([^a-z0-9]|$)`).test(text));
  const ratio = profile.skills.length ? matched.length / Math.min(profile.skills.length, 12) : 0;
  return {
    score: Math.min(Math.round(ratio * 80), 80),
    matchedSkills: matched.slice(0, 8),
    missingSkills: [],
    reason: 'Estimated from skill keywords (AI scoring was unavailable).',
    summary: [],
    method: 'keyword',
  };
}

async function scoreBatch(profile, jobs, signal) {
  try {
    const { results } = await generateStructured({
      system: MATCHER_SYSTEM,
      prompt: `Score each job for this candidate.\n\n${profileBlock(profile)}\n\n${jobsBlock(jobs)}`,
      schema: scoreOutputSchema,
      temperature: 0.1,
      signal,
    });
    const byIndex = new Map(results.map((r) => [r.index, r]));
    return jobs.map((job, i) => {
      const r = byIndex.get(i);
      if (!r) return keywordMatch(profile, job); // model skipped this job
      return {
        score: Math.round(Math.min(Math.max(r.score, 0), 100)),
        matchedSkills: clipList(r.matchedSkills, 8, 60),
        missingSkills: clipList(r.missingSkills, 6, 60),
        reason: clip(r.reason, 160),
        summary: clipList(r.summary, 4, 140),
        method: 'ai',
      };
    });
  } catch (err) {
    if (signal?.aborted) throw err;
    logger.warn('AI scoring failed for a batch, using keyword fallback', { code: err.code });
    return jobs.map((job) => keywordMatch(profile, job));
  }
}

/** Returns the jobs with a `match` object added, in the same order. */
export async function scoreJobs(profile, jobs, { signal } = {}) {
  const batches = [];
  for (let i = 0; i < jobs.length; i += BATCH_SIZE) batches.push(jobs.slice(i, i + BATCH_SIZE));

  const scored = new Array(batches.length);
  let next = 0;
  const worker = async () => {
    while (next < batches.length) {
      const i = next++;
      scored[i] = await scoreBatch(profile, batches[i], signal);
    }
  };
  await Promise.all(Array.from({ length: Math.min(BATCH_CONCURRENCY, batches.length) }, worker));

  const matches = scored.flat();
  return jobs.map((job, i) => ({ ...job, match: matches[i] }));
}
