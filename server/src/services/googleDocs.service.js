// Google Docs export. A user-triggered action, so this is a normal service (not an MCP tool).
// Uses only the drive.file scope: the app can see and edit only the files it creates.
// Tokens are stored AES-256-GCM encrypted and are never logged or sent to the client.
import crypto from 'node:crypto';
import { env } from '../config/env.js';
import { User } from '../models/User.model.js';
import { ApiError } from '../utils/ApiError.js';
import { encrypt, decrypt } from '../utils/crypto.js';
import { logger } from '../utils/logger.js';

export const DOCS_SCOPE = 'https://www.googleapis.com/auth/drive.file';

const TOKEN_URL = 'https://oauth2.googleapis.com/token';
const REVOKE_URL = 'https://oauth2.googleapis.com/revoke';
// Multipart upload of plain text that Drive converts into a Google Doc
const UPLOAD_URL = 'https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id,webViewLink';
const REQUEST_TIMEOUT_MS = 20_000;
const EXPIRY_MARGIN_MS = 60_000; // refresh a minute early

const TOKEN_FIELDS = '+googleDocs.accessTokenEnc +googleDocs.refreshTokenEnc +googleDocs.expiresAt';

const notConnected = () =>
  new ApiError(409, 'DOCS_NOT_CONNECTED', 'Connect Google Docs to export your cover letter.', { connectUrl: '/auth/google/docs' });
const unavailable = () => new ApiError(502, 'DOCS_UNAVAILABLE', 'Google Docs is not responding right now. Please try again.');

const expiryFrom = (expiresIn) => new Date(Date.now() + (Number(expiresIn) > 0 ? Number(expiresIn) : 3600) * 1000);

/** Saves tokens from the Docs consent screen. A missing refresh token keeps the stored one. */
export async function storeDocsTokens(userId, { accessToken, refreshToken, expiresIn }) {
  const set = {
    'googleDocs.connected': true,
    'googleDocs.accessTokenEnc': encrypt(accessToken),
    'googleDocs.expiresAt': expiryFrom(expiresIn),
  };
  if (refreshToken) set['googleDocs.refreshTokenEnc'] = encrypt(refreshToken);
  await User.updateOne({ _id: userId }, { $set: set });
}

async function clearDocsTokens(userId) {
  await User.updateOne(
    { _id: userId },
    {
      $set: { 'googleDocs.connected': false },
      $unset: { 'googleDocs.accessTokenEnc': 1, 'googleDocs.refreshTokenEnc': 1, 'googleDocs.expiresAt': 1 },
    },
  );
}

/** Revokes the grant at Google (best effort) and removes the stored tokens. */
export async function disconnectDocs(userId) {
  const user = await User.findById(userId).select(TOKEN_FIELDS).lean();
  const stored = user?.googleDocs?.refreshTokenEnc ?? user?.googleDocs?.accessTokenEnc;
  if (stored) {
    try {
      const res = await fetch(REVOKE_URL, {
        method: 'POST',
        headers: { 'content-type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({ token: decrypt(stored) }),
        signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      });
      if (!res.ok) logger.warn('Google token revoke failed', { status: res.status });
    } catch (err) {
      logger.warn('Google token revoke failed', { name: err.name });
    }
  }
  await clearDocsTokens(userId);
}

function readTokens(user) {
  const docs = user?.googleDocs;
  if (!docs?.connected || !docs.accessTokenEnc) return null;
  try {
    return {
      accessToken: decrypt(docs.accessTokenEnc),
      refreshToken: docs.refreshTokenEnc ? decrypt(docs.refreshTokenEnc) : null,
      expiresAt: docs.expiresAt ? new Date(docs.expiresAt).getTime() : 0,
    };
  } catch {
    // Undecryptable (e.g. the encryption key changed): ask the user to reconnect
    logger.warn('Stored Google Docs tokens could not be decrypted');
    return null;
  }
}

async function refreshAccessToken(userId, refreshToken) {
  let res;
  try {
    res = await fetch(TOKEN_URL, {
      method: 'POST',
      headers: { 'content-type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        client_id: env.GOOGLE_CLIENT_ID,
        client_secret: env.GOOGLE_CLIENT_SECRET,
        refresh_token: refreshToken,
        grant_type: 'refresh_token',
      }),
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });
  } catch (err) {
    logger.warn('Google token refresh failed', { name: err.name });
    throw unavailable();
  }

  const body = await res.json().catch(() => ({}));
  if (!res.ok || !body.access_token) {
    logger.warn('Google token refresh rejected', { status: res.status, error: body.error });
    // invalid_grant: the user revoked access or the refresh token expired
    if (res.status === 400 || res.status === 401) {
      await clearDocsTokens(userId);
      throw notConnected();
    }
    throw unavailable();
  }

  await storeDocsTokens(userId, { accessToken: body.access_token, refreshToken: body.refresh_token, expiresIn: body.expires_in });
  return body.access_token;
}

async function getAccessToken(userId, { forceRefresh = false } = {}) {
  const user = await User.findById(userId).select(TOKEN_FIELDS).lean();
  const tokens = readTokens(user);
  if (!tokens) throw notConnected();
  if (!forceRefresh && tokens.expiresAt - EXPIRY_MARGIN_MS > Date.now()) return tokens.accessToken;
  if (!tokens.refreshToken) {
    await clearDocsTokens(userId);
    throw notConnected();
  }
  return refreshAccessToken(userId, tokens.refreshToken);
}

function multipartBody(metadata, text) {
  const boundary = `job-agent-${crypto.randomUUID()}`;
  const body = [
    `--${boundary}`,
    'Content-Type: application/json; charset=UTF-8',
    '',
    JSON.stringify(metadata),
    `--${boundary}`,
    'Content-Type: text/plain; charset=UTF-8',
    '',
    text,
    `--${boundary}--`,
    '',
  ].join('\r\n');
  return { body, contentType: `multipart/related; boundary=${boundary}` };
}

async function uploadDoc(accessToken, { title, text }) {
  const { body, contentType } = multipartBody({ name: title, mimeType: 'application/vnd.google-apps.document' }, text);
  try {
    return await fetch(UPLOAD_URL, {
      method: 'POST',
      headers: { authorization: `Bearer ${accessToken}`, 'content-type': contentType },
      body,
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });
  } catch (err) {
    logger.warn('Google Docs upload failed', { name: err.name });
    throw unavailable();
  }
}

/** Creates a Google Doc with the given text in the user's Drive. Returns { id, url }. */
export async function createGoogleDoc(userId, { title, text }) {
  let res = await uploadDoc(await getAccessToken(userId), { title, text });

  // The access token was revoked or expired early: refresh once and retry
  if (res.status === 401) res = await uploadDoc(await getAccessToken(userId, { forceRefresh: true }), { title, text });

  if (!res.ok) {
    const reason = (await res.json().catch(() => ({})))?.error?.errors?.[0]?.reason;
    logger.warn('Google Docs export rejected', { status: res.status, reason });
    if (res.status === 401 || reason === 'insufficientPermissions' || reason === 'insufficientScopes') {
      await clearDocsTokens(userId);
      throw notConnected();
    }
    if (res.status === 403 && reason === 'accessNotConfigured') {
      throw new ApiError(502, 'DOCS_UNAVAILABLE', 'The Google Drive API is not enabled for this app.');
    }
    throw unavailable();
  }

  const file = await res.json();
  return { id: file.id, url: file.webViewLink || `https://docs.google.com/document/d/${encodeURIComponent(file.id)}/edit` };
}
