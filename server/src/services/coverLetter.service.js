// Cover letters: one Gemini call per draft, stored as CoverLetter documents.
// Not part of the agent: these are plain user-triggered services.
import { z } from 'zod';
import { CoverLetter, COVER_LETTER_MAX_LENGTH } from '../models/CoverLetter.model.js';
import { Job } from '../models/Job.model.js';
import { Resume } from '../models/Resume.model.js';
import { ApiError } from '../utils/ApiError.js';
import { generateStructured } from './gemini.service.js';
import { createGoogleDoc } from './googleDocs.service.js';
import { COVER_LETTER_SYSTEM, wrapUntrusted } from '../agent/prompts.js';

const RESUME_EXCERPT_CHARS = 6000;

const letterOutputSchema = z.object({
  content: z
    .string()
    .min(400, 'The letter is too short')
    .max(5000, 'The letter is too long')
    .refine((text) => !/\[[^\]\n]{2,40}\]/.test(text), 'The letter contains placeholders in square brackets'),
});

const JOB_SUMMARY_FIELDS = 'role company location applyUrl search';

export function toPublicCoverLetter(letter, job = null) {
  return {
    id: String(letter._id),
    jobId: String(letter.job),
    content: letter.content,
    version: letter.version,
    googleDocUrl: letter.googleDocUrl ?? null,
    exportedAt: letter.exportedAt ?? null,
    createdAt: letter.createdAt,
    updatedAt: letter.updatedAt,
    job: job
      ? { id: String(job._id), searchId: String(job.search), role: job.role, company: job.company, location: job.location, applyUrl: job.applyUrl }
      : null,
  };
}

// Tidy model output: unify line endings and collapse runs of blank lines
const tidy = (text) => text.replace(/\r\n?/g, '\n').replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim();

function buildPrompt(user, resume, job) {
  const profile = resume.profile ?? {};
  const candidate = [
    `Name: ${user.name}`,
    `Years of experience: ${profile.experienceYears ?? 0}`,
    `Skills: ${(profile.skills ?? []).join(', ') || 'not listed'}`,
    `Past roles: ${(profile.pastRoles ?? []).join('; ') || 'not listed'}`,
    `Education: ${(profile.education ?? []).join('; ') || 'not listed'}`,
    `Summary: ${profile.summary || 'not provided'}`,
    '',
    'Resume excerpt:',
    (resume.extractedText ?? '').slice(0, RESUME_EXCERPT_CHARS),
  ].join('\n');

  const posting = [
    `Role: ${job.role}`,
    `Company: ${job.company}`,
    `Location: ${job.location || 'not specified'}`,
    `Skills the candidate has for it: ${(job.match?.matchedSkills ?? []).join(', ') || 'unknown'}`,
    `Skills the candidate is missing: ${(job.match?.missingSkills ?? []).join(', ') || 'none noted'}`,
    '',
    'Description:',
    job.description || 'No description provided.',
  ].join('\n');

  return [
    'Write a cover letter for this candidate and job posting.',
    wrapUntrusted('candidate', candidate),
    wrapUntrusted('job_posting', posting),
    'Return JSON with a single "content" field holding the complete letter as plain text.',
  ].join('\n\n');
}

/** Drafts a new cover letter version for an owned job. */
export async function generateCoverLetter(user, job) {
  const resume = await Resume.findOne({ user: user._id, isActive: true }).select('+extractedText').lean();
  if (!resume) throw ApiError.badRequest('Upload your resume before drafting a cover letter.', 'RESUME_REQUIRED');

  const { content } = await generateStructured({
    system: COVER_LETTER_SYSTEM,
    prompt: buildPrompt(user, resume, job),
    schema: letterOutputSchema,
    temperature: 0.6,
    maxOutputTokens: 2048,
  });

  const latest = await CoverLetter.findOne({ user: user._id, job: job._id }).sort({ version: -1 }).select('version').lean();
  const letter = await CoverLetter.create({
    user: user._id,
    job: job._id,
    content: tidy(content).slice(0, COVER_LETTER_MAX_LENGTH),
    version: (latest?.version ?? 0) + 1,
  });
  return toPublicCoverLetter(letter.toObject(), job);
}

async function loadJobSummary(userId, jobId) {
  return Job.findOne({ _id: jobId, user: userId }).select(JOB_SUMMARY_FIELDS).lean();
}

export async function getCoverLetter(userId, letter) {
  return toPublicCoverLetter(letter, await loadJobSummary(userId, letter.job));
}

export async function updateCoverLetter(userId, letter, { content }) {
  const updated = await CoverLetter.findOneAndUpdate(
    { _id: letter._id, user: userId },
    { $set: { content: tidy(content) } },
    { new: true, runValidators: true },
  ).lean();
  if (!updated) throw ApiError.notFound('Cover letter not found');
  return toPublicCoverLetter(updated, await loadJobSummary(userId, updated.job));
}

/** Newest letter id per job, for showing "Open cover letter" on job details. */
export async function latestLetterIdForJob(userId, jobId) {
  const latest = await CoverLetter.findOne({ user: userId, job: jobId }).sort({ version: -1 }).select('_id').lean();
  return latest ? String(latest._id) : null;
}

/** Exports the letter to a new Google Doc and remembers its URL. */
export async function exportCoverLetter(userId, letter) {
  const job = await loadJobSummary(userId, letter.job);
  const title = job ? `Cover letter: ${job.role} at ${job.company}` : 'Cover letter';
  const doc = await createGoogleDoc(userId, { title: title.slice(0, 200), text: letter.content });

  const updated = await CoverLetter.findOneAndUpdate(
    { _id: letter._id, user: userId },
    { $set: { googleDocUrl: doc.url, exportedAt: new Date() } },
    { new: true },
  ).lean();
  if (!updated) throw ApiError.notFound('Cover letter not found');
  return toPublicCoverLetter(updated, job);
}
