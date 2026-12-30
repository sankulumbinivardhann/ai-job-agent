// Search runs: start / cancel / list / delete, plus the background agent execution that
// records feed steps, saves scored jobs and keeps stats up to date.
import mongoose from 'mongoose';
import { Search, ACTIVE_STATUSES } from '../models/Search.model.js';
import { Job } from '../models/Job.model.js';
import { Resume } from '../models/Resume.model.js';
import { SavedJob } from '../models/SavedJob.model.js';
import { CoverLetter } from '../models/CoverLetter.model.js';
import * as runEvents from '../agent/runEvents.js';
import { getMcpRegistry } from '../agent/mcpClient.js';
import { runAgent } from '../agent/agentRunner.js';
import { createJobSearchTask } from '../agent/jobSearch.task.js';
import { ApiError } from '../utils/ApiError.js';
import { logger } from '../utils/logger.js';

const activeStatus = () => mongoose.trusted({ $in: ACTIVE_STATUSES }); // operator filter, bypasses sanitizeFilter
const startingUsers = new Set(); // guards the check-then-create window against double submits

export function toPublicSearch(search, { withSteps = false } = {}) {
  return {
    id: String(search._id),
    input: search.input,
    status: search.status,
    queriesUsed: search.queriesUsed ?? [],
    rounds: search.rounds ?? 0,
    stats: search.stats,
    summary: search.summary ?? '',
    error: search.error ?? null,
    startedAt: search.startedAt ?? null,
    finishedAt: search.finishedAt ?? null,
    createdAt: search.createdAt,
    ...(withSteps ? { steps: search.steps ?? [] } : {}),
  };
}

export async function startSearch(userId, input) {
  const uid = String(userId);
  if (startingUsers.has(uid)) throw new ApiError(409, 'SEARCH_ALREADY_RUNNING', 'A search is already starting.');
  startingUsers.add(uid);
  try {
    const resume = await Resume.findOne({ user: userId, isActive: true }).select('profile').lean();
    if (!resume) throw ApiError.badRequest('Upload your resume before starting a search.', 'RESUME_REQUIRED');

    const active = await Search.findOne({ user: userId, status: activeStatus() }).select('_id').lean();
    if (active || runEvents.hasActiveRunForUser(uid)) {
      throw new ApiError(409, 'SEARCH_ALREADY_RUNNING', 'You already have a search running. Wait for it or cancel it first.', {
        searchId: active ? String(active._id) : null,
      });
    }

    const search = await Search.create({
      user: userId,
      input: { ...input, location: `${input.locations.join(', ')} + Remote` },
      status: 'queued',
    });
    const run = runEvents.createRun(search._id, uid);
    // Runs in the background; executeSearch never rejects.
    executeSearch(search, resume.profile, run);
    return search.toObject();
  } finally {
    startingUsers.delete(uid);
  }
}

async function saveJobs(search, jobs) {
  if (!jobs.length) return;
  await Job.bulkWrite(
    jobs.map((job) => ({
      updateOne: {
        filter: { search: search._id, externalId: job.externalId },
        update: {
          $setOnInsert: { search: search._id, user: search.user, externalId: job.externalId },
          $set: {
            role: job.title,
            company: job.company,
            companyLogo: job.companyLogo ?? null,
            location: job.location ?? '',
            isRemote: Boolean(job.isRemote),
            postedAt: job.postedAt ? new Date(job.postedAt) : null,
            salary: job.salary ?? null,
            employmentType: job.employmentType ?? null,
            source: { name: job.source?.name ?? 'Unknown', domain: job.source?.domain ?? null },
            applyUrl: job.applyUrl,
            description: job.description ?? '',
            match: job.match,
            dedupeKey: job.dedupeKey,
          },
        },
        upsert: true,
      },
    })),
    { ordered: false },
  );
}

function finishMessage(result, stats) {
  const summary = `${stats.found} ${stats.found === 1 ? 'job' : 'jobs'}, ${stats.strongMatches} strong ${
    stats.strongMatches === 1 ? 'match' : 'matches'
  }`;
  if (result.status === 'completed') return `Done! Found ${summary}.`;
  if (result.status === 'cancelled') return `Search cancelled. Kept what was found so far: ${summary}.`;
  return `Stopped early (${result.stopReason}). Kept what was found so far: ${summary}.`;
}

async function executeSearch(search, profile, run) {
  const searchId = search._id;
  let seq = 0;

  // Persist a step to the feed log, then push it to live SSE subscribers.
  const emit = async (type, message, meta = {}) => {
    const step = { seq: seq++, type, message: String(message).slice(0, 500), meta, at: new Date() };
    await Search.updateOne({ _id: searchId }, { $push: { steps: step } });
    runEvents.publishStep(searchId, step);
  };

  try {
    await Search.updateOne({ _id: searchId }, { $set: { status: 'running', startedAt: new Date() } });

    let registry;
    try {
      registry = await getMcpRegistry();
    } catch (err) {
      logger.error('Could not start MCP servers', err);
      throw new ApiError(503, 'TOOLS_UNAVAILABLE', 'The job search tool could not be started. Please try again later.');
    }

    const task = createJobSearchTask({
      input: search.input,
      profile,
      emit,
      serverOf: registry.serverOf,
      store: {
        saveJobs: (jobs) => saveJobs(search, jobs),
        saveProgress: (fields) => Search.updateOne({ _id: searchId }, { $set: fields }),
      },
    });

    const result = await runAgent({
      systemPrompt: task.systemPrompt,
      userPrompt: task.userPrompt,
      registry,
      limits: task.limits,
      signal: run.controller.signal,
      context: { userId: search.user, searchId },
      hooks: task.hooks,
    });

    const { stats, rounds } = task.getState();
    const status = result.status === 'cancelled' ? 'cancelled' : 'completed';
    await emit('done', finishMessage(result, stats), {
      status,
      stopReason: result.stopReason ?? null,
      stats,
      toolCalls: result.toolCalls,
    });
    await Search.updateOne(
      { _id: searchId },
      { $set: { status, stats, rounds: Math.min(rounds, 3), summary: result.finalText.slice(0, 2000), finishedAt: new Date() } },
    );
  } catch (err) {
    const known = err instanceof ApiError;
    if (!known) logger.error('Search run failed', err);
    const message = known ? err.message : 'The search failed unexpectedly. Please try again.';
    await emit('error', message, { status: 'failed', code: known ? err.code : 'INTERNAL_ERROR' }).catch(() => {});
    await Search.updateOne({ _id: searchId }, { $set: { status: 'failed', error: message, finishedAt: new Date() } }).catch(() => {});
  } finally {
    runEvents.endRun(searchId);
  }
}

export async function cancelSearch(search) {
  if (!ACTIVE_STATUSES.includes(search.status)) {
    throw ApiError.conflict('This search is not running.', 'SEARCH_NOT_RUNNING');
  }
  if (!runEvents.cancelRun(search._id)) {
    // No live run in this process (e.g. orphaned): close it directly.
    await Search.updateOne({ _id: search._id }, { $set: { status: 'cancelled', finishedAt: new Date() } });
  }
}

export async function listSearches(userId, { page, limit }) {
  const filter = { user: userId };
  const [items, total] = await Promise.all([
    Search.find(filter)
      .select('-steps')
      .sort({ createdAt: -1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .lean(),
    Search.countDocuments(filter),
  ]);
  return { items: items.map((s) => toPublicSearch(s)), page, limit, total, totalPages: Math.ceil(total / limit) };
}

export async function deleteSearch(search) {
  if (ACTIVE_STATUSES.includes(search.status)) {
    throw ApiError.conflict('Cancel the search before deleting it.', 'SEARCH_RUNNING');
  }
  // Jobs the user saved or wrote a cover letter for stay (the board and letters keep working);
  // the rest go with the search.
  const [savedJobIds, letterJobIds] = await Promise.all([
    SavedJob.find({ user: search.user }).distinct('job'),
    CoverLetter.find({ user: search.user }).distinct('job'),
  ]);
  const keep = [...savedJobIds, ...letterJobIds];
  await Job.deleteMany({ search: search._id, _id: mongoose.trusted({ $nin: keep }) });
  await Search.deleteOne({ _id: search._id });
}

// Runs that were in progress when the process stopped can never finish: mark them failed.
export async function recoverInterruptedSearches() {
  const { modifiedCount } = await Search.updateMany(
    { status: activeStatus() },
    { $set: { status: 'failed', error: 'Interrupted by a server restart.', finishedAt: new Date() } },
  );
  if (modifiedCount) logger.warn(`Marked ${modifiedCount} interrupted search(es) as failed`);
}

export const getSteps = (searchId) => Search.findById(searchId).select('steps status').lean();
