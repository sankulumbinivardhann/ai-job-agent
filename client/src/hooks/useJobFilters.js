import { useCallback, useMemo } from 'react';
import { useSearchParams } from 'react-router';

export const DEFAULT_FILTERS = { minScore: 0, location: '', hasSalary: false, sort: 'score' };

// Filters live in the URL (?minScore=70&location=pune&salary=1&sort=date), so they survive
// refreshes and can be shared or bookmarked.
export function useJobFilters() {
  const [params, setParams] = useSearchParams();

  const filters = useMemo(() => {
    const minScore = Number(params.get('minScore'));
    return {
      minScore: Number.isFinite(minScore) ? Math.min(Math.max(Math.round(minScore), 0), 100) : 0,
      location: params.get('location') ?? '',
      hasSalary: params.get('salary') === '1',
      sort: params.get('sort') === 'date' ? 'date' : 'score',
    };
  }, [params]);

  const setFilters = useCallback(
    (changes) => {
      setParams(
        (prev) => {
          const next = new URLSearchParams(prev);
          const merged = { ...filters, ...changes };
          const put = (key, value, isDefault) => (isDefault ? next.delete(key) : next.set(key, value));
          put('minScore', String(merged.minScore), !merged.minScore);
          put('location', merged.location, !merged.location);
          put('salary', '1', !merged.hasSalary);
          put('sort', merged.sort, merged.sort === 'score');
          return next;
        },
        { replace: true },
      );
    },
    [filters, setParams],
  );

  const resetFilters = useCallback(() => setFilters(DEFAULT_FILTERS), [setFilters]);
  const isFiltered =
    filters.minScore !== DEFAULT_FILTERS.minScore || Boolean(filters.location) || filters.hasSalary || filters.sort !== 'score';

  return { filters, setFilters, resetFilters, isFiltered };
}
