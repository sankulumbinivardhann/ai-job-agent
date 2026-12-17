import linkedin from '@/assets/source-icons/linkedin.svg';
import naukri from '@/assets/source-icons/naukri.svg';
import indeed from '@/assets/source-icons/indeed.svg';
import glassdoor from '@/assets/source-icons/glassdoor.svg';
import generic from '@/assets/source-icons/generic.svg';

export const GENERIC_SOURCE_ICON = generic;

const LOCAL_ICONS = [
  { match: /linkedin/i, icon: linkedin },
  { match: /naukri/i, icon: naukri },
  { match: /indeed/i, icon: indeed },
  { match: /glassdoor/i, icon: glassdoor },
];

const SAFE_DOMAIN = /^[a-z0-9.-]+\.[a-z]{2,}$/i;

// Local icon for the big job boards, the site's favicon for anything else, globe as fallback.
export function sourceIcon(source) {
  const key = `${source?.name ?? ''} ${source?.domain ?? ''}`;
  const local = LOCAL_ICONS.find((entry) => entry.match.test(key));
  if (local) return local.icon;
  if (source?.domain && SAFE_DOMAIN.test(source.domain)) {
    return `https://www.google.com/s2/favicons?domain=${encodeURIComponent(source.domain)}&sz=32`;
  }
  return generic;
}
