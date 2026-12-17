// Shared Gemini client + helpers. All model output is validated with zod.
import { GoogleGenAI } from '@google/genai';
import { z } from 'zod';
import { env } from '../config/env.js';
import { ApiError } from '../utils/ApiError.js';
import { logger } from '../utils/logger.js';

export const ai = new GoogleGenAI({ apiKey: env.GEMINI_API_KEY });
export const GEMINI_MODEL = env.GEMINI_MODEL;

// Gemini accepts a JSON-schema subset; the $schema key is not needed.
export function toGeminiSchema(zodSchema) {
  const { $schema: _schemaUri, ...schema } = z.toJSONSchema(zodSchema, { target: 'draft-2020-12' });
  return schema;
}

// Maps SDK/HTTP errors to API errors without leaking provider details.
export function toAiError(err) {
  if (err?.name === 'AbortError' || err instanceof ApiError) return err;
  const status = err?.status ?? err?.code;
  logger.error('Gemini request failed', { status, message: err?.message?.slice(0, 200) });
  if (status === 429) return new ApiError(503, 'AI_RATE_LIMITED', 'The AI service is busy right now. Please try again in a minute.');
  return new ApiError(502, 'AI_UNAVAILABLE', 'The AI service could not complete the request. Please try again.');
}

/**
 * Asks Gemini for JSON matching `schema` (zod). Invalid output is retried once
 * with a correction hint; a second failure raises AI_OUTPUT_INVALID.
 */
export async function generateStructured({ system, prompt, schema, temperature = 0.2, signal, maxOutputTokens = 4096 }) {
  const config = {
    systemInstruction: system,
    temperature,
    maxOutputTokens,
    responseMimeType: 'application/json',
    responseJsonSchema: toGeminiSchema(schema),
    ...(signal ? { abortSignal: signal } : {}),
  };

  let contents = prompt;
  for (let attempt = 1; attempt <= 2; attempt += 1) {
    let text;
    try {
      const response = await ai.models.generateContent({ model: GEMINI_MODEL, contents, config });
      text = response.text;
    } catch (err) {
      throw toAiError(err);
    }

    const result = safeParseJson(text, schema);
    if (result.success) return result.data;

    logger.warn('Gemini returned invalid structured output', { attempt, issue: result.error });
    contents = `${prompt}\n\nYour previous answer was not valid for the required JSON schema (${result.error}). Respond again with JSON that matches the schema exactly.`;
  }
  throw new ApiError(502, 'AI_OUTPUT_INVALID', 'The AI returned an unexpected answer. Please try again.');
}

function safeParseJson(text, schema) {
  if (!text) return { success: false, error: 'empty response' };
  let data;
  try {
    data = JSON.parse(text);
  } catch {
    return { success: false, error: 'not valid JSON' };
  }
  const parsed = schema.safeParse(data);
  if (parsed.success) return parsed;
  const issue = parsed.error.issues[0];
  return { success: false, error: `${issue.path.join('.') || 'root'}: ${issue.message}` };
}
