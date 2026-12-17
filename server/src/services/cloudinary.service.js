// Resume file storage. PDFs are uploaded as private "raw" assets in a per-user folder,
// so they are never publicly reachable; viewing goes through short-lived signed links.
import crypto from 'node:crypto';
import cloudinary from '../config/cloudinary.js';
import { ApiError } from '../utils/ApiError.js';
import { logger } from '../utils/logger.js';

const RESOURCE = { resource_type: 'raw', type: 'private' };
const DOWNLOAD_LINK_TTL_SECONDS = 5 * 60;

export function uploadResumePdf(buffer, userId) {
  return new Promise((resolve, reject) => {
    const stream = cloudinary.uploader.upload_stream(
      {
        ...RESOURCE,
        folder: `job-agent/resumes/${userId}`,
        public_id: `${crypto.randomUUID()}.pdf`, // raw assets keep the extension in the id
        overwrite: false,
      },
      (err, result) => {
        if (err || !result) {
          logger.error('Cloudinary upload failed', { message: err?.message, http_code: err?.http_code });
          return reject(new ApiError(502, 'STORAGE_ERROR', 'Could not store your resume. Please try again.'));
        }
        resolve({ publicId: result.public_id, url: result.secure_url });
      },
    );
    stream.end(buffer);
  });
}

// Best effort: a failed delete must not break the user's request.
export async function deleteResumeFile(publicId) {
  if (!publicId) return;
  try {
    await cloudinary.uploader.destroy(publicId, { ...RESOURCE, invalidate: true });
  } catch (err) {
    logger.warn('Cloudinary delete failed', { message: err?.message });
  }
}

// Time-limited link to the private PDF (served via the Cloudinary API host).
export function getResumeDownloadUrl(publicId) {
  return cloudinary.utils.private_download_url(publicId, '', {
    resource_type: 'raw',
    type: 'private',
    expires_at: Math.floor(Date.now() / 1000) + DOWNLOAD_LINK_TTL_SECONDS,
  });
}
