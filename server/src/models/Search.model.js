import mongoose from 'mongoose';

export const SEARCH_STATUSES = ['queued', 'running', 'completed', 'failed', 'cancelled'];
export const ACTIVE_STATUSES = ['queued', 'running'];
export const STEP_TYPES = ['plan', 'search', 'dedupe', 'score', 'retry', 'done', 'error'];

// One entry of the live agent feed. `seq` orders steps and lets SSE clients resume.
const stepSchema = new mongoose.Schema(
  {
    seq: { type: Number, required: true },
    type: { type: String, enum: STEP_TYPES, required: true },
    message: { type: String, required: true, maxlength: 500 },
    meta: { type: mongoose.Schema.Types.Mixed, default: {} },
    at: { type: Date, default: Date.now },
  },
  { _id: false },
);

const searchSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    input: {
      role: { type: String, required: true, trim: true, maxlength: 100 },
      location: { type: String, required: true, trim: true, maxlength: 100 },
      experienceYears: { type: Number, required: true, min: 0, max: 60 },
    },
    status: { type: String, enum: SEARCH_STATUSES, default: 'queued', index: true },
    queriesUsed: { type: [String], default: [] },
    rounds: { type: Number, default: 0 },
    steps: { type: [stepSchema], default: [] },
    stats: {
      found: { type: Number, default: 0 },
      duplicatesRemoved: { type: Number, default: 0 },
      scored: { type: Number, default: 0 },
      strongMatches: { type: Number, default: 0 },
    },
    summary: { type: String, default: '', maxlength: 2000 }, // the agent's closing summary
    error: { type: String, default: null },
    startedAt: Date,
    finishedAt: Date,
  },
  { timestamps: true },
);

searchSchema.index({ user: 1, createdAt: -1 });

export const Search = mongoose.model('Search', searchSchema);
