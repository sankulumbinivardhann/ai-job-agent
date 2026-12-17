import { User } from '../models/User.model.js';
import { ApiError } from '../utils/ApiError.js';

// Creates the user on first Google sign-in; refreshes name/avatar on later sign-ins.
export async function findOrCreateGoogleUser(profile) {
  const email = profile.emails?.find((e) => e.verified !== false)?.value?.toLowerCase();
  if (!email) throw ApiError.badRequest('Your Google account has no verified email', 'NO_EMAIL');

  const name = profile.displayName?.trim() || email.split('@')[0];
  const avatar = profile.photos?.[0]?.value ?? null;

  return User.findOneAndUpdate(
    { googleId: String(profile.id) },
    { $set: { name, avatar, email }, $setOnInsert: { googleId: String(profile.id) } },
    { upsert: true, new: true, runValidators: true },
  );
}
