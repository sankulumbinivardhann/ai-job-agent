import mongoose from 'mongoose';

const profileSchema = new mongoose.Schema(
  {
    skills: { type: [String], default: [] },
    experienceYears: { type: Number, min: 0, max: 60, default: 0 },
    education: { type: [String], default: [] },
    pastRoles: { type: [String], default: [] },
    summary: { type: String, default: '', maxlength: 1000 },
  },
  { _id: false },
);

const resumeSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    fileUrl: { type: String, required: true },
    cloudinaryPublicId: { type: String, required: true },
    originalName: { type: String, required: true, maxlength: 200 },
    extractedText: { type: String, select: false },
    profile: { type: profileSchema, default: () => ({}) },
    isActive: { type: Boolean, default: true },
  },
  { timestamps: true },
);

// At most one active resume per user
resumeSchema.index({ user: 1, isActive: 1 }, { unique: true, partialFilterExpression: { isActive: true }, name: 'one_active_resume_per_user' });

export const Resume = mongoose.model('Resume', resumeSchema);
