// Passport: Google OAuth 2.0 sign-in. Only the user id is stored in the session.
import passport from 'passport';
import { Strategy as GoogleStrategy } from 'passport-google-oauth20';
import { env } from './env.js';
import { User } from '../models/User.model.js';
import { findOrCreateGoogleUser } from '../services/auth.service.js';
import { DOCS_SCOPE, storeDocsTokens } from '../services/googleDocs.service.js';

export const LOGIN_SCOPES = ['profile', 'email'];

passport.use(
  'google',
  new GoogleStrategy(
    {
      clientID: env.GOOGLE_CLIENT_ID,
      clientSecret: env.GOOGLE_CLIENT_SECRET,
      callbackURL: env.GOOGLE_CALLBACK_URL,
      state: true, // OAuth CSRF protection (nonce kept in the session)
      pkce: true,
    },
    async (_accessToken, _refreshToken, profile, done) => {
      // Login tokens are not needed after sign-in, so they are never stored.
      try {
        const user = await findOrCreateGoogleUser(profile);
        done(null, user);
      } catch (err) {
        done(err);
      }
    },
  ),
);

// Incremental authorization for Google Docs export (drive.file only). Used with
// passport.authorize(), so the signed-in user stays the same; the tokens are attached
// to that user, encrypted. Only requested when the user first exports a letter.
passport.use(
  'google-docs',
  new GoogleStrategy(
    {
      clientID: env.GOOGLE_CLIENT_ID,
      clientSecret: env.GOOGLE_CLIENT_SECRET,
      callbackURL: env.GOOGLE_DOCS_CALLBACK_URL,
      state: true,
      pkce: true,
      passReqToCallback: true,
    },
    async (req, accessToken, refreshToken, params, profile, done) => {
      try {
        if (!req.user) return done(null, false, { message: 'not_signed_in' });
        // The consent must come from the same Google account the user signed in with
        if (profile.id !== req.user.googleId) return done(null, false, { message: 'account_mismatch' });
        // With granular consent the user can untick the Drive permission
        const granted = String(params?.scope ?? '').split(' ');
        if (!granted.includes(DOCS_SCOPE)) return done(null, false, { message: 'scope_denied' });

        await storeDocsTokens(req.user._id, { accessToken, refreshToken, expiresIn: params?.expires_in });
        done(null, { docsConnected: true });
      } catch (err) {
        done(err);
      }
    },
  ),
);

passport.serializeUser((user, done) => done(null, String(user._id)));

passport.deserializeUser(async (id, done) => {
  try {
    // Token fields are select:false, so they are never loaded onto req.user.
    const user = await User.findById(id).lean();
    done(null, user ?? false); // false = deleted user → treated as logged out
  } catch (err) {
    done(err);
  }
});

export default passport;
