import mongoose from 'mongoose';

export const COVER_LETTER_MAX_LENGTH = 10000;

const coverLetterSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    job: { type: mongoose.Schema.Types.ObjectId, ref: 'Job', required: true },
    content: { type: String, required: true, maxlength: COVER_LETTER_MAX_LENGTH },
    // Each new draft for the same job gets the next version number
    version: { type: Number, required: true, min: 1 },
    googleDocUrl: { type: String, default: null },
    exportedAt: { type: Date, default: null },
  },
  { timestamps: true },
);

coverLetterSchema.index({ user: 1, job: 1, version: -1 });

export const CoverLetter = mongoose.model('CoverLetter', coverLetterSchema);
