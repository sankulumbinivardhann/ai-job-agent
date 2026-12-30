// JSearch (RapidAPI) adapter: raw API → normalized Job shape.
// Every raw field is treated as optional so small API changes don't break the server.
import {
  SourceError,
  cleanText,
  formatSalary,
  hostnameOf,
  isHttpUrl,
  makeDedupeKey,
  truncate,
} from './normalize.js';

const TIMEOUT_MS = 40_000; // JSearch can take 10s+ at busy times; must stay below the MCP client's 45s tool timeout
export const SOURCE_ID = 'jsearch';

// Maps years of experience to JSearch's job_requirements filter.
function experienceFilter(years) {
  if (years === undefined || years === null) return null;
  if (years < 1) return 'no_experience';
  if (years < 3) return 'under_3_years_experience';
  return 'more_than_3_years_experience';
}

function config() {
  const key = process.env.RAPIDAPI_KEY;
  const host = process.env.RAPIDAPI_JSEARCH_HOST;
  if (!key || !host) {
    throw new SourceError('The job-search server is not configured: set RAPIDAPI_KEY and RAPIDAPI_JSEARCH_HOST.');
  }
  return { key, host };
}

async function request(path, params) {
  const { key, host } = config();
  const url = new URL(`https://${host}${path}`);
  for (const [k, v] of Object.entries(params)) {
    if (v !== undefined && v !== null && v !== '') url.searchParams.set(k, String(v));
  }

  let res;
  try {
    res = await fetch(url, {
      headers: { 'x-rapidapi-key': key, 'x-rapidapi-host': host, accept: 'application/json' },
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
  } catch (err) {
    if (err?.name === 'TimeoutError') throw new SourceError('The job API timed out. Try again or use a simpler query.', { retryable: true });
    throw new SourceError('Could not reach the job API. Check the network connection.', { retryable: true });
  }

  if (res.status === 429) throw new SourceError('Job API quota or rate limit exceeded. Wait before searching again.', { retryable: true });
  if (res.status === 401 || res.status === 403) {
    throw new SourceError('The job API rejected the credentials. Check RAPIDAPI_KEY and that the key is subscribed to JSearch.');
  }
  if (!res.ok) throw new SourceError(`The job API returned an error (HTTP ${res.status}).`, { retryable: res.status >= 500 });

  try {
    return await res.json();
  } catch {
    throw new SourceError('The job API returned an unreadable response.', { retryable: true });
  }
}

function locationOf(raw) {
  if (raw.job_location) return cleanText(raw.job_location);
  const parts = [raw.job_city, raw.job_state, raw.job_country].filter(Boolean);
  if (parts.length) return parts.join(', ');
  return raw.job_is_remote ? 'Remote' : 'Location not specified';
}

function postedAtOf(raw) {
  if (raw.job_posted_at_datetime_utc) {
    const d = new Date(raw.job_posted_at_datetime_utc);
    if (!Number.isNaN(d.getTime())) return d.toISOString();
  }
  if (Number.isFinite(raw.job_posted_at_timestamp)) return new Date(raw.job_posted_at_timestamp * 1000).toISOString();
  return null;
}

function salaryOf(raw) {
  if (typeof raw.job_salary === 'string' && raw.job_salary.trim()) return raw.job_salary.trim();
  return formatSalary({
    min: raw.job_min_salary,
    max: raw.job_max_salary,
    currency: raw.job_salary_currency,
    period: raw.job_salary_period,
  });
}

// Prefer the main apply link; fall back to the first valid apply option.
function applyOf(raw) {
  const candidates = [
    { url: raw.job_apply_link, publisher: raw.job_publisher },
    ...(Array.isArray(raw.apply_options) ? raw.apply_options.map((o) => ({ url: o?.apply_link, publisher: o?.publisher })) : []),
  ];
  return candidates.find((c) => isHttpUrl(c.url)) ?? null;
}

export function normalizeJob(raw, { descriptionLimit } = {}) {
  if (!raw?.job_id || !raw.job_title) return null;
  const apply = applyOf(raw);
  if (!apply) return null; // a job the user can't open is useless

  const title = cleanText(raw.job_title);
  const company = cleanText(raw.employer_name) || 'Unknown company';
  const location = locationOf(raw);
  const fullDescription = cleanText(raw.job_description);
  const { text: description, truncated } = descriptionLimit
    ? truncate(fullDescription, descriptionLimit)
    : { text: fullDescription, truncated: false };

  return {
    externalId: `${SOURCE_ID}:${raw.job_id}`,
    title,
    company,
    companyLogo: isHttpUrl(raw.employer_logo) ? raw.employer_logo : null,
    location,
    isRemote: Boolean(raw.job_is_remote),
    postedAt: postedAtOf(raw),
    salary: salaryOf(raw),
    employmentType: raw.job_employment_type ?? null,
    source: { name: cleanText(apply.publisher || raw.job_publisher) || hostnameOf(apply.url) || 'Unknown', domain: hostnameOf(apply.url) },
    applyUrl: apply.url,
    description,
    descriptionTruncated: truncated,
    dedupeKey: makeDedupeKey({ company, title, location }),
  };
}

// /search-v2 returns { data: { jobs: [...] } }; /job-details still returns { data: [...] }.
const rawJobsOf = (body) => {
  if (Array.isArray(body?.data)) return body.data;
  if (Array.isArray(body?.data?.jobs)) return body.data.jobs;
  return [];
};

/**
 * @param {{ query: string, location?: string, country?: string, experienceYears?: number,
 *           page?: number, remoteOnly?: boolean, datePosted?: string }} params
 */
export async function searchJobs({ query, location, country, experienceYears, page = 1, remoteOnly, datePosted, descriptionLimit }) {
  // JSearch works best with the location inside the query text ("node developer in Bangalore").
  const fullQuery = location ? `${query} in ${location}` : query;
  // JSearch retired /search (it now returns 404); /search-v2 takes the same parameters.
  const body = await request('/search-v2', {
    query: fullQuery,
    page,
    num_pages: 1,
    country: country?.toLowerCase(),
    date_posted: datePosted ?? 'all',
    job_requirements: experienceFilter(experienceYears),
    work_from_home: remoteOnly ? 'true' : undefined,
  });
  return rawJobsOf(body)
    .map((raw) => normalizeJob(raw, { descriptionLimit }))
    .filter(Boolean);
}

export async function getJobDetails(sourceJobId, { country } = {}) {
  const body = await request('/job-details', { job_id: sourceJobId, country: country?.toLowerCase() });
  const raw = rawJobsOf(body)[0];
  return raw ? normalizeJob(raw) : null;
}
