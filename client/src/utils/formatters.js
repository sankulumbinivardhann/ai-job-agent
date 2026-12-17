// Display formatters. All return plain strings (rendered as text, never HTML).

const dateFormatter = new Intl.DateTimeFormat(undefined, { day: 'numeric', month: 'short', year: 'numeric' });
const relativeFormatter = new Intl.RelativeTimeFormat(undefined, { numeric: 'auto' });

const UNITS = [
  ['year', 365 * 24 * 3600],
  ['month', 30 * 24 * 3600],
  ['week', 7 * 24 * 3600],
  ['day', 24 * 3600],
  ['hour', 3600],
  ['minute', 60],
];

export function formatDate(value) {
  const date = value ? new Date(value) : null;
  return date && !Number.isNaN(date.getTime()) ? dateFormatter.format(date) : '';
}

// "2 days ago", "yesterday", "just now"
export function formatRelative(value) {
  const date = value ? new Date(value) : null;
  if (!date || Number.isNaN(date.getTime())) return '';
  const seconds = (date.getTime() - Date.now()) / 1000;
  for (const [unit, size] of UNITS) {
    if (Math.abs(seconds) >= size) return relativeFormatter.format(Math.round(seconds / size), unit);
  }
  return 'just now';
}

export function formatYears(years) {
  const n = Number(years) || 0;
  if (n === 0) return 'No professional experience';
  return `${n} ${n === 1 ? 'year' : 'years'} of experience`;
}

export const formatSalary = (salary) => (salary && String(salary).trim()) || 'Not disclosed';

export function matchTier(score) {
  if (score >= 80) return 'high';
  if (score >= 60) return 'medium';
  return 'low';
}
