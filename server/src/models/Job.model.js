import mongoose from 'mongoose';

const jobSchema = new mongoose.Schema(
  {
    search: { type: mongoose.Schema.Types.ObjectId, ref: 'Search', required: true, index: true },
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    externalId: { type: String, required: true },
    role: { type: String, required: true },
    company: { type: String, required: true },
    companyLogo: { type: String, default: null },
    location: { type: String, default: '' },
    isRemote: { type: Boolean, default: false },
    postedAt: { type: Date, default: null },
    salary: { type: String, default: null }, // null → shown as "Not disclosed"
    employmentType: { type: String, default: null },
    source: {
      name: { type: String, default: 'Unknown' },
      domain: { type: String, default: null },
    },
    applyUrl: { type: String, required: true },
    description: { type: String, default: '' },
    match: {
      score: { type: Number, min: 0, max: 100, default: 0 },
      matchedSkills: { type: [String], default: [] },
      missingSkills: { type: [String], default: [] },
      reason: { type: String, default: '' },
      summary: { type: [String], default: [] }, // max 4 bullets
      method: { type: String, enum: ['ai', 'keyword'], default: 'ai' },
    },
    dedupeKey: { type: String, required: true },
  },
  { timestamps: true },
);

jobSchema.index({ search: 1, 'match.score': -1 });
jobSchema.index({ search: 1, externalId: 1 }, { unique: true }); // upsert key

export const Job = mongoose.model('Job', jobSchema);
