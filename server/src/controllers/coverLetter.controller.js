import * as coverLetterService from '../services/coverLetter.service.js';

export async function generateCoverLetter(req, res) {
  const coverLetter = await coverLetterService.generateCoverLetter(req.user, req.resource);
  res.status(201).json({ success: true, data: { coverLetter } });
}

export async function getCoverLetter(req, res) {
  const coverLetter = await coverLetterService.getCoverLetter(req.user._id, req.resource);
  res.json({ success: true, data: { coverLetter } });
}

export async function updateCoverLetter(req, res) {
  const coverLetter = await coverLetterService.updateCoverLetter(req.user._id, req.resource, req.body);
  res.json({ success: true, data: { coverLetter } });
}

export async function exportCoverLetter(req, res) {
  const coverLetter = await coverLetterService.exportCoverLetter(req.user._id, req.resource);
  res.json({ success: true, data: { coverLetter, url: coverLetter.googleDocUrl } });
}
