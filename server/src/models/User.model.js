import mongoose from 'mongoose';

const userSchema = new mongoose.Schema(
  {
    googleId: { type: String, required: true, unique: true },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    name: { type: String, required: true, trim: true, maxlength: 200 },
    avatar: { type: String, default: null },
    // Google Docs export (incremental OAuth). Tokens are AES-256-GCM encrypted and never selected by default.
    googleDocs: {
      connected: { type: Boolean, default: false },
      accessTokenEnc: { type: String, select: false },
      refreshTokenEnc: { type: String, select: false },
      expiresAt: { type: Date, select: false },
    },
  },
  { timestamps: true },
);

// Safe shape for API responses
userSchema.methods.toPublic = function toPublic() {
  return toPublicUser(this);
};

export function toPublicUser(user) {
  return {
    id: String(user._id),
    email: user.email,
    name: user.name,
    avatar: user.avatar,
    googleDocsConnected: Boolean(user.googleDocs?.connected),
  };
}

export const User = mongoose.model('User', userSchema);
