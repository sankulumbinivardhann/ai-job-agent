import * as savedJobService from '../services/savedJob.service.js';
import { toPublicSavedJob } from '../services/savedJob.service.js';

export async function saveJob(req, res) {
  const saved = await savedJobService.saveJob(req.user._id, req.body);
  res.status(201).json({ success: true, data: { savedJob: toPublicSavedJob(saved) } });
}

export async function updateSavedJob(req, res) {
  const saved = await savedJobService.updateSavedJob(req.resource, req.body);
  res.json({ success: true, data: { savedJob: toPublicSavedJob(saved) } });
}

export async function deleteSavedJob(req, res) {
  await savedJobService.deleteSavedJob(req.resource);
  res.json({ success: true, data: { deleted: true } });
}

export async function listSavedJobs(req, res) {
  res.json({ success: true, data: await savedJobService.listGroupedSavedJobs(req.user._id) });
}
