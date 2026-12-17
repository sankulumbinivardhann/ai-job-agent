// Saved jobs / application tracking. Every write is scoped to the user.
import { SavedJob, SAVED_JOB_STATUSES } from '../models/SavedJob.model.js';
import { assertOwnedJob } from './job.service.js';

export function toPublicSavedJob(saved) {
  return {
    id: String(saved._id),
    jobId: String(saved.job?._id ?? saved.job),
    status: saved.status,
    notes: saved.notes,
    appliedAt: saved.appliedAt,
    createdAt: saved.createdAt,
    updatedAt: saved.updatedAt,
  };
}

// Status-dependent fields: the first move to "applied" records when it happened.
function statusUpdate(status, current) {
  const set = { status };
  if (status === 'applied' && !current?.appliedAt) set.appliedAt = new Date();
  return set;
}

/** Saves a job (idempotent). With `status`, also sets it, e.g. "applied" from the apply prompt. */
export async function saveJob(userId, { jobId, status }) {
  await assertOwnedJob(userId, jobId);
  const existing = await SavedJob.findOne({ user: userId, job: jobId }).lean();

  const update = {
    $setOnInsert: { user: userId, job: jobId },
    ...(status ? { $set: statusUpdate(status, existing) } : {}),
  };
  return SavedJob.findOneAndUpdate({ user: userId, job: jobId }, update, {
    upsert: true,
    new: true,
    runValidators: true,
    setDefaultsOnInsert: true,
  }).lean();
}

export async function updateSavedJob(saved, { status, notes }) {
  const set = {};
  if (status) Object.assign(set, statusUpdate(status, saved));
  if (notes !== undefined) set.notes = notes;
  return SavedJob.findOneAndUpdate({ _id: saved._id, user: saved.user }, { $set: set }, { new: true, runValidators: true }).lean();
}

export async function deleteSavedJob(saved) {
  await SavedJob.deleteOne({ _id: saved._id, user: saved.user });
}

const JOB_FIELDS = 'search role company companyLogo location isRemote postedAt salary source applyUrl match.score';

/** All saved jobs grouped by status (newest activity first), each with a compact job summary. */
export async function listGroupedSavedJobs(userId) {
  const saved = await SavedJob.find({ user: userId }).sort({ updatedAt: -1 }).populate('job', JOB_FIELDS).lean();

  const groups = Object.fromEntries(SAVED_JOB_STATUSES.map((status) => [status, []]));
  for (const item of saved) {
    if (!item.job) continue; // job no longer exists
    groups[item.status].push({
      ...toPublicSavedJob(item),
      job: {
        id: String(item.job._id),
        searchId: String(item.job.search),
        role: item.job.role,
        company: item.job.company,
        companyLogo: item.job.companyLogo,
        location: item.job.location,
        isRemote: item.job.isRemote,
        postedAt: item.job.postedAt,
        salary: item.job.salary,
        source: item.job.source,
        applyUrl: item.job.applyUrl,
        match: { score: item.job.match?.score ?? 0 },
      },
    });
  }
  const total = Object.values(groups).reduce((n, list) => n + list.length, 0);
  return { groups, total, statuses: SAVED_JOB_STATUSES };
}
