import mongoose from 'mongoose';

export const SAVED_JOB_STATUSES = ['saved', 'applied', 'interview', 'rejected'];

const savedJobSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    job: { type: mongoose.Schema.Types.ObjectId, ref: 'Job', required: true },
    status: { type: String, enum: SAVED_JOB_STATUSES, default: 'saved' },
    notes: { type: String, default: '', maxlength: 2000 },
    appliedAt: { type: Date, default: null },
  },
  { timestamps: true },
);

savedJobSchema.index({ user: 1, job: 1 }, { unique: true });

export const SavedJob = mongoose.model('SavedJob', savedJobSchema);
