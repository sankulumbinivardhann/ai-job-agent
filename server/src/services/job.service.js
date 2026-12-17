// Read side of jobs: filtered lists per search and full details (always scoped to the user).
import mongoose from 'mongoose';
import { Job } from '../models/Job.model.js';
import { SavedJob } from '../models/SavedJob.model.js';
import { ApiError } from '../utils/ApiError.js';
import { latestLetterIdForJob } from './coverLetter.service.js';

const MAX_JOBS_PER_SEARCH = 300;
const SORTS = {
  score: { 'match.score': -1, postedAt: -1, _id: 1 },
  date: { postedAt: -1, 'match.score': -1, _id: 1 },
};

const escapeRegex = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

export function toPublicJob(job, saved = null, { withDescription = false } = {}) {
  return {
    id: String(job._id),
    searchId: String(job.search),
    role: job.role,
    company: job.company,
    companyLogo: job.companyLogo,
    location: job.location,
    isRemote: job.isRemote,
    postedAt: job.postedAt,
    salary: job.salary,
    employmentType: job.employmentType,
    source: job.source,
    applyUrl: job.applyUrl,
    match: job.match,
    saved: saved ? { id: String(saved._id), status: saved.status, notes: saved.notes, appliedAt: saved.appliedAt } : null,
    ...(withDescription ? { description: job.description } : {}),
  };
}

async function savedMapFor(userId, jobIds) {
  if (!jobIds.length) return new Map();
  const saved = await SavedJob.find({ user: userId, job: mongoose.trusted({ $in: jobIds }) }).lean();
  return new Map(saved.map((s) => [String(s.job), s]));
}

export async function listJobsForSearch(userId, searchId, { minScore, location, hasSalary, sort }) {
  const base = { user: userId, search: searchId };
  const filter = { ...base };
  // Operator filters are built here from validated values only, so they are marked trusted.
  if (minScore > 0) filter['match.score'] = mongoose.trusted({ $gte: minScore });
  if (location) filter.location = mongoose.trusted({ $regex: escapeRegex(location), $options: 'i' });
  if (hasSalary) filter.salary = mongoose.trusted({ $nin: [null, ''] });

  const [jobs, total, locations] = await Promise.all([
    Job.find(filter).select('-description').sort(SORTS[sort]).limit(MAX_JOBS_PER_SEARCH).lean(),
    Job.countDocuments(base),
    Job.distinct('location', base),
  ]);
  const saved = await savedMapFor(userId, jobs.map((j) => j._id));

  return {
    jobs: jobs.map((j) => toPublicJob(j, saved.get(String(j._id)))),
    count: jobs.length,
    total,
    locations: locations.filter(Boolean).sort((a, b) => a.localeCompare(b)),
  };
}

export async function getJobDetails(userId, job) {
  const [saved, coverLetterId] = await Promise.all([
    SavedJob.findOne({ user: userId, job: job._id }).lean(),
    latestLetterIdForJob(userId, job._id),
  ]);
  return { ...toPublicJob(job, saved, { withDescription: true }), coverLetterId };
}

export async function assertOwnedJob(userId, jobId) {
  const job = await Job.findOne({ _id: jobId, user: userId }).select('_id').lean();
  if (!job) throw ApiError.notFound('Job not found');
  return job;
}
