// Resume business logic: upload/replace pipeline, profile edits, deletion.
import { Resume } from '../models/Resume.model.js';
import { ApiError } from '../utils/ApiError.js';
import { extractPdfText, normalizeProfile, parseResumeProfile } from './resumeParser.service.js';
import { deleteResumeFile, getResumeDownloadUrl, uploadResumePdf } from './cloudinary.service.js';

const activeFilter = (userId) => ({ user: userId, isActive: true });

export function toPublicResume(resume) {
  if (!resume) return null;
  return {
    id: String(resume._id),
    originalName: resume.originalName,
    profile: {
      skills: resume.profile?.skills ?? [],
      experienceYears: resume.profile?.experienceYears ?? 0,
      education: resume.profile?.education ?? [],
      pastRoles: resume.profile?.pastRoles ?? [],
      summary: resume.profile?.summary ?? '',
    },
    createdAt: resume.createdAt,
    updatedAt: resume.updatedAt,
  };
}

// Browsers/busboy hand over non-ASCII file names as latin1; also strip paths and control chars.
function cleanFileName(name) {
  let decoded = name ?? '';
  try {
    decoded = Buffer.from(decoded, 'latin1').toString('utf8');
  } catch {
    /* keep the raw name */
  }
  const base = decoded.split(/[\\/]/).pop().replace(/[\u0000-\u001f\u007f<>]/g, '').trim();
  return (base || 'resume.pdf').slice(0, 200);
}

export function getActiveResume(userId) {
  return Resume.findOne(activeFilter(userId)).lean();
}

/**
 * Upload pipeline: PDF → text → Gemini profile → Cloudinary → MongoDB.
 * Parsing runs first so an unreadable PDF never reaches storage. Replacing a resume
 * deletes the previous file from Cloudinary only after the new one is saved.
 */
export async function uploadResume(userId, file) {
  const text = await extractPdfText(file.buffer);
  const profile = await parseResumeProfile(text);
  const stored = await uploadResumePdf(file.buffer, userId);

  let previous;
  let resume;
  try {
    previous = await Resume.findOne(activeFilter(userId)).select('cloudinaryPublicId').lean();
    resume = await Resume.findOneAndUpdate(
      activeFilter(userId),
      {
        $set: {
          fileUrl: stored.url,
          cloudinaryPublicId: stored.publicId,
          originalName: cleanFileName(file.originalname),
          extractedText: text,
          profile,
        },
      },
      { upsert: true, new: true, runValidators: true, setDefaultsOnInsert: true },
    ).lean();
  } catch (err) {
    await deleteResumeFile(stored.publicId); // don't leave an orphaned file behind
    throw err;
  }

  if (previous?.cloudinaryPublicId && previous.cloudinaryPublicId !== stored.publicId) {
    await deleteResumeFile(previous.cloudinaryPublicId);
  }
  return resume;
}

// User edits to the extracted profile; only the provided fields change.
export async function updateProfile(userId, changes) {
  const resume = await Resume.findOne(activeFilter(userId));
  if (!resume) throw ApiError.notFound('Upload a resume first');

  const merged = { ...resume.profile.toObject(), ...changes };
  resume.profile = normalizeProfile(merged);
  await resume.save();
  return resume.toObject();
}

export async function deleteResume(userId) {
  const resume = await Resume.findOneAndDelete(activeFilter(userId)).lean();
  if (!resume) throw ApiError.notFound('No resume to delete');
  await deleteResumeFile(resume.cloudinaryPublicId);
}

export async function getResumeFileUrl(userId) {
  const resume = await Resume.findOne(activeFilter(userId)).select('cloudinaryPublicId').lean();
  if (!resume) throw ApiError.notFound('No resume uploaded');
  return getResumeDownloadUrl(resume.cloudinaryPublicId);
}
