import * as resumeService from '../services/resume.service.js';
import { toPublicResume } from '../services/resume.service.js';

export async function getResume(req, res) {
  const resume = await resumeService.getActiveResume(req.user._id);
  res.json({ success: true, data: { resume: toPublicResume(resume) } });
}

export async function uploadResume(req, res) {
  const resume = await resumeService.uploadResume(req.user._id, req.file);
  res.status(201).json({ success: true, data: { resume: toPublicResume(resume) } });
}

export async function updateProfile(req, res) {
  const resume = await resumeService.updateProfile(req.user._id, req.body);
  res.json({ success: true, data: { resume: toPublicResume(resume) } });
}

export async function deleteResume(req, res) {
  await resumeService.deleteResume(req.user._id);
  res.json({ success: true, data: { deleted: true } });
}

// Opens the private PDF via a short-lived signed link
export async function openResumeFile(req, res) {
  const url = await resumeService.getResumeFileUrl(req.user._id);
  res.set('Cache-Control', 'no-store');
  res.redirect(302, url);
}
