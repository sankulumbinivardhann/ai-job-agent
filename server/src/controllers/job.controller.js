import * as jobService from '../services/job.service.js';

export async function listSearchJobs(req, res) {
  const data = await jobService.listJobsForSearch(req.user._id, req.resource._id, req.query);
  res.json({ success: true, data });
}

export async function getJob(req, res) {
  const job = await jobService.getJobDetails(req.user._id, req.resource);
  res.json({ success: true, data: { job } });
}
