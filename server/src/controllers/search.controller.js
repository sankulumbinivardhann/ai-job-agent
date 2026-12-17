import * as searchService from '../services/search.service.js';
import { toPublicSearch } from '../services/search.service.js';
import * as runEvents from '../agent/runEvents.js';
import { ACTIVE_STATUSES } from '../models/Search.model.js';

const HEARTBEAT_MS = 15_000;

export async function startSearch(req, res) {
  const search = await searchService.startSearch(req.user._id, req.body);
  res.status(202).json({ success: true, data: { searchId: String(search._id) } });
}

export async function listSearches(req, res) {
  res.json({ success: true, data: await searchService.listSearches(req.user._id, req.query) });
}

export function getSearch(req, res) {
  res.json({ success: true, data: { search: toPublicSearch(req.resource, { withSteps: true }) } });
}

export async function cancelSearch(req, res) {
  await searchService.cancelSearch(req.resource);
  res.json({ success: true, data: { cancelling: true } });
}

export async function deleteSearch(req, res) {
  await searchService.deleteSearch(req.resource);
  res.json({ success: true, data: { deleted: true } });
}

/**
 * SSE live feed. Replays stored steps first (so it works after a refresh), then streams
 * live steps, sends a heartbeat every 15 s and closes after `done` / `error`.
 * Supports EventSource auto-reconnect via Last-Event-ID (= step seq).
 */
export async function streamSearch(req, res) {
  const searchId = req.resource._id;

  res.status(200).set({
    'Content-Type': 'text/event-stream; charset=utf-8',
    'Cache-Control': 'no-cache, no-transform',
    Connection: 'keep-alive',
    'X-Accel-Buffering': 'no', // disable proxy buffering (nginx)
  });
  res.flushHeaders();

  const lastEventId = Number.parseInt(req.get('Last-Event-ID') ?? '', 10);
  let lastSent = Number.isFinite(lastEventId) ? lastEventId : -1;
  let closed = false;
  let replaying = true;
  const buffered = [];
  let heartbeat = null;
  let unsubscribe = () => {};

  const cleanup = () => {
    if (closed) return;
    closed = true;
    clearInterval(heartbeat);
    unsubscribe();
  };
  const finish = (status) => {
    if (closed) return;
    res.write(`event: end\ndata: ${JSON.stringify({ status: status ?? null })}\n\n`);
    cleanup();
    res.end();
  };
  const send = (step) => {
    if (closed || step.seq <= lastSent) return;
    lastSent = step.seq;
    res.write(`id: ${step.seq}\nevent: step\ndata: ${JSON.stringify(step)}\n\n`);
  };
  const onLive = (step) => {
    send(step);
    if (step.type === 'done' || step.type === 'error') finish(step.meta?.status);
  };

  req.on('close', cleanup);

  // Subscribe BEFORE reading stored steps so nothing emitted in between is lost.
  unsubscribe = runEvents.subscribe(
    searchId,
    (step) => (replaying ? buffered.push(step) : onLive(step)),
    () => finish(null),
  );

  const stored = await searchService.getSteps(searchId);
  for (const step of stored?.steps ?? []) send(step);
  replaying = false;
  for (const step of buffered) onLive(step);

  if (!stored || !ACTIVE_STATUSES.includes(stored.status) || !runEvents.getRun(searchId)) {
    return finish(stored?.status);
  }
  heartbeat = setInterval(() => !closed && res.write(': heartbeat\n\n'), HEARTBEAT_MS);
}
