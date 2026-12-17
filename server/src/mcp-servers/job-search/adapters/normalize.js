// Source-independent helpers: every adapter returns jobs in this normalized shape.
//
// Job = {
//   externalId, title, company, companyLogo, location, isRemote, postedAt (ISO|null),
//   salary (string|null), employmentType, source: { name, domain }, applyUrl,
//   description, descriptionTruncated, dedupeKey
// }

export const DESCRIPTION_LIMIT = 1500;

const COMPANY_SUFFIXES =
  /\b(inc|incorporated|llc|ltd|limited|pvt|private|plc|gmbh|corp|corporation|co|company|technologies|technology|solutions|services|group)\b/g;

const simplify = (value) =>
  String(value ?? '')
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9 ]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

// Same company + title + location (normalized) = same job, whichever board listed it.
export function makeDedupeKey({ company, title, location }) {
  const companyKey = simplify(company).replace(COMPANY_SUFFIXES, '').replace(/\s+/g, ' ').trim();
  return [companyKey, simplify(title), simplify(location)].join('|');
}

export function dedupeJobs(jobs) {
  const seen = new Set();
  const unique = [];
  for (const job of jobs) {
    if (seen.has(job.dedupeKey)) continue;
    seen.add(job.dedupeKey);
    unique.push(job);
  }
  return { jobs: unique, duplicatesRemoved: jobs.length - unique.length };
}

export function cleanText(value) {
  return String(value ?? '')
    .replace(/\r/g, '')
    .replace(/[ \t]+/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

export function truncate(text, limit = DESCRIPTION_LIMIT) {
  if (text.length <= limit) return { text, truncated: false };
  const cut = text.slice(0, limit);
  const lastSpace = cut.lastIndexOf(' ');
  return { text: `${cut.slice(0, lastSpace > limit * 0.8 ? lastSpace : limit)}…`, truncated: true };
}

export function hostnameOf(url) {
  try {
    return new URL(url).hostname.replace(/^www\./, '');
  } catch {
    return null;
  }
}

export function isHttpUrl(url) {
  try {
    const { protocol } = new URL(url);
    return protocol === 'https:' || protocol === 'http:';
  } catch {
    return false;
  }
}

const compactNumber = new Intl.NumberFormat('en', { notation: 'compact', maximumFractionDigits: 1 });

// "USD 90K–120K / year", "INR 12L / month" style strings; null when nothing is known.
export function formatSalary({ min, max, currency, period }) {
  const lo = Number(min) > 0 ? Number(min) : null;
  const hi = Number(max) > 0 ? Number(max) : null;
  if (!lo && !hi) return null;
  const range = lo && hi && lo !== hi ? `${compactNumber.format(lo)}–${compactNumber.format(hi)}` : compactNumber.format(lo ?? hi);
  const unit = period ? ` / ${String(period).toLowerCase()}` : '';
  return `${currency ? `${currency} ` : ''}${range}${unit}`;
}

// Error with a message that is safe and useful to show to the model / user.
export class SourceError extends Error {
  constructor(message, { retryable = false } = {}) {
    super(message);
    this.name = 'SourceError';
    this.retryable = retryable;
  }
}
