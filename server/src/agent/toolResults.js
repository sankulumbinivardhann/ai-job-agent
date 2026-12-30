// Validates job objects coming back from MCP tools before the backend uses or stores them.
// MCP servers are separate processes (and could be third-party), so their output is untrusted:
// links must be http(s), text is length-capped, and malformed jobs are dropped.
import { z } from 'zod';

const isHttpUrl = (value) => {
  try {
    const { protocol } = new URL(value);
    return protocol === 'https:' || protocol === 'http:';
  } catch {
    return false;
  }
};

const httpUrl = z.string().max(2048).refine(isHttpUrl, 'Must be an http(s) URL');
const clipped = (max) => z.string().transform((s) => s.trim().slice(0, max));

const toolJobSchema = z.object({
  // JSearch /search-v2 job ids are long (~420 chars with the "jsearch:" prefix)
  externalId: z.string().min(1).max(1000),
  dedupeKey: z.string().max(600).optional(),
  title: clipped(300).pipe(z.string().min(1)),
  company: clipped(200).catch('Unknown company'),
  companyLogo: httpUrl.nullable().catch(null),
  location: clipped(200).catch(''),
  isRemote: z.boolean().catch(false),
  postedAt: z
    .string()
    .refine((s) => !Number.isNaN(Date.parse(s)))
    .nullable()
    .catch(null),
  salary: clipped(120).nullable().catch(null),
  employmentType: clipped(60).nullable().catch(null),
  source: z
    .object({ name: clipped(100), domain: clipped(253).nullable().catch(null) })
    .catch({ name: 'Unknown', domain: null }),
  applyUrl: httpUrl,
  description: clipped(5000).catch(''),
});

/** Returns the valid jobs (with a dedupeKey) and how many were dropped. */
export function parseToolJobs(list) {
  const jobs = [];
  let invalid = 0;
  for (const raw of Array.isArray(list) ? list : []) {
    const result = toolJobSchema.safeParse(raw);
    if (!result.success) {
      invalid += 1;
      continue;
    }
    jobs.push({ ...result.data, dedupeKey: result.data.dedupeKey || result.data.externalId });
  }
  return { jobs, invalid };
}
