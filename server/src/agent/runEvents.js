// In-process registry of live agent runs: one event channel + AbortController per search.
// Steps are persisted to MongoDB by the search service; this only fans them out to SSE clients.
import { EventEmitter } from 'node:events';

const runs = new Map(); // searchId → { emitter, controller, userId }

export function createRun(searchId, userId) {
  const emitter = new EventEmitter();
  emitter.setMaxListeners(50); // several tabs may watch the same run
  const run = { emitter, controller: new AbortController(), userId: String(userId) };
  runs.set(String(searchId), run);
  return run;
}

export const getRun = (searchId) => runs.get(String(searchId)) ?? null;

export const hasActiveRunForUser = (userId) => [...runs.values()].some((r) => r.userId === String(userId));

export function publishStep(searchId, step) {
  runs.get(String(searchId))?.emitter.emit('step', step);
}

// Returns an unsubscribe function. onEnd fires when the run finishes.
export function subscribe(searchId, onStep, onEnd = () => {}) {
  const run = runs.get(String(searchId));
  if (!run) return () => {};
  run.emitter.on('step', onStep);
  run.emitter.once('end', onEnd);
  return () => {
    run.emitter.off('step', onStep);
    run.emitter.off('end', onEnd);
  };
}

export function cancelRun(searchId) {
  const run = runs.get(String(searchId));
  if (!run) return false;
  run.controller.abort(new Error('cancelled'));
  return true;
}

export function endRun(searchId) {
  const run = runs.get(String(searchId));
  if (!run) return;
  run.emitter.emit('end');
  run.emitter.removeAllListeners();
  runs.delete(String(searchId));
}

export function abortAllRuns() {
  for (const run of runs.values()) run.controller.abort(new Error('shutdown'));
}
