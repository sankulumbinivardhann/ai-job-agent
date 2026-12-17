// Upload pipeline step 1-2: PDF bytes → plain text → structured profile (Gemini).
import { PDFParse } from 'pdf-parse';
import { z } from 'zod';
import { generateStructured } from './gemini.service.js';
import { RESUME_PARSER_SYSTEM, wrapUntrusted } from '../agent/prompts.js';
import { ApiError } from '../utils/ApiError.js';

const MAX_TEXT_CHARS = 30_000; // plenty for any resume, bounds prompt size
const MIN_TEXT_CHARS = 150; // less than this is almost certainly a scanned/image PDF

// Shape requested from Gemini (kept simple: Gemini supports a JSON-schema subset).
const profileOutputSchema = z.object({
  skills: z.array(z.string()),
  experienceYears: z.number(),
  education: z.array(z.string()),
  pastRoles: z.array(z.string()),
  summary: z.string(),
});

export async function extractPdfText(buffer) {
  const parser = new PDFParse({ data: new Uint8Array(buffer) });
  try {
    const result = await parser.getText();
    const text = (result.text ?? '')
      .replace(/\r/g, '')
      .replace(/[ \t]+/g, ' ')
      .replace(/\n{3,}/g, '\n\n')
      .trim();
    if (text.length < MIN_TEXT_CHARS) {
      throw ApiError.badRequest(
        "We couldn't read any text in this PDF. If it's a scanned image, please upload a text-based PDF.",
        'RESUME_UNREADABLE',
      );
    }
    return text.slice(0, MAX_TEXT_CHARS);
  } catch (err) {
    if (err instanceof ApiError) throw err;
    throw ApiError.badRequest('This PDF could not be opened. It may be corrupted or password-protected.', 'RESUME_UNREADABLE');
  } finally {
    await parser.destroy().catch(() => {});
  }
}

const cleanList = (items, max, maxLen) => {
  const seen = new Set();
  const out = [];
  for (const raw of items) {
    const value = String(raw).replace(/\s+/g, ' ').trim().slice(0, maxLen);
    const key = value.toLowerCase();
    if (!value || seen.has(key)) continue;
    seen.add(key);
    out.push(value);
    if (out.length === max) break;
  }
  return out;
};

// Applies hard limits regardless of what the model returned.
export function normalizeProfile(profile) {
  const years = Number.isFinite(profile.experienceYears) ? profile.experienceYears : 0;
  return {
    skills: cleanList(profile.skills ?? [], 60, 60),
    experienceYears: Math.round(Math.min(Math.max(years, 0), 60) * 10) / 10,
    education: cleanList(profile.education ?? [], 10, 200),
    pastRoles: cleanList(profile.pastRoles ?? [], 15, 150),
    summary: String(profile.summary ?? '').trim().slice(0, 1000),
  };
}

export async function parseResumeProfile(text) {
  const profile = await generateStructured({
    system: RESUME_PARSER_SYSTEM,
    prompt: `Extract the candidate profile from this resume.\n\n${wrapUntrusted('resume', text)}`,
    schema: profileOutputSchema,
    temperature: 0.1,
  });
  return normalizeProfile(profile);
}
