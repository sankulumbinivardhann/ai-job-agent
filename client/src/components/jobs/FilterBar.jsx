import { useEffect, useId, useState } from 'react';
import Button from '@/components/common/Button.jsx';
import styles from './FilterBar.module.scss';

const LOCATION_DEBOUNCE_MS = 300;

export default function FilterBar({ filters, onChange, onReset, isFiltered, locations = [], count, total }) {
  const ids = { score: useId(), location: useId(), salary: useId(), sort: useId(), list: useId() };
  const [location, setLocation] = useState(filters.location);
  const [minScore, setMinScore] = useState(filters.minScore);
  // Local mirrors of URL-backed values: URL updates render a moment later, and a controlled
  // input bound straight to them would briefly snap back after each click
  const [hasSalary, setHasSalary] = useState(filters.hasSalary);
  const [sort, setSort] = useState(filters.sort);

  // Keep local inputs in sync when filters change from outside (reset, back button)
  useEffect(() => setLocation(filters.location), [filters.location]);
  useEffect(() => setMinScore(filters.minScore), [filters.minScore]);
  useEffect(() => setHasSalary(filters.hasSalary), [filters.hasSalary]);
  useEffect(() => setSort(filters.sort), [filters.sort]);

  // Debounce typing before it triggers a request
  useEffect(() => {
    if (location === filters.location) return undefined;
    const t = setTimeout(() => onChange({ location }), LOCATION_DEBOUNCE_MS);
    return () => clearTimeout(t);
  }, [location, filters.location, onChange]);

  return (
    <div className={styles.bar}>
      <div className={styles.controls} role="group" aria-label="Filter jobs">
        <div className={styles.field}>
          <label htmlFor={ids.score}>
            Min match <output htmlFor={ids.score}>{minScore}%</output>
          </label>
          <input
            id={ids.score}
            type="range"
            min="0"
            max="100"
            step="5"
            value={minScore}
            onChange={(e) => setMinScore(Number(e.target.value))}
            // Commit on release / keyboard step, not on every pixel of a drag
            onPointerUp={() => onChange({ minScore })}
            onKeyUp={() => onChange({ minScore })}
          />
        </div>

        <div className={styles.field}>
          <label htmlFor={ids.location}>Location</label>
          <input
            id={ids.location}
            type="search"
            list={ids.list}
            value={location}
            onChange={(e) => setLocation(e.target.value)}
            placeholder="Any location"
            maxLength={100}
          />
          <datalist id={ids.list}>
            {locations.map((l) => (
              <option key={l} value={l} />
            ))}
          </datalist>
        </div>

        <div className={`${styles.field} ${styles.toggleField}`}>
          <input
            id={ids.salary}
            type="checkbox"
            role="switch"
            className={styles.switch}
            checked={hasSalary}
            onChange={(e) => {
              setHasSalary(e.target.checked);
              onChange({ hasSalary: e.target.checked });
            }}
          />
          <label htmlFor={ids.salary}>Has salary</label>
        </div>

        <div className={styles.field}>
          <label htmlFor={ids.sort}>Sort by</label>
          <select
            id={ids.sort}
            value={sort}
            onChange={(e) => {
              setSort(e.target.value);
              onChange({ sort: e.target.value });
            }}
          >
            <option value="score">Best match</option>
            <option value="date">Newest</option>
          </select>
        </div>
      </div>

      <div className={styles.summary}>
        <p aria-live="polite">
          Showing <strong>{count}</strong> of <strong>{total}</strong> {total === 1 ? 'job' : 'jobs'}
        </p>
        {isFiltered && (
          <Button variant="ghost" size="sm" onClick={onReset}>
            Reset filters
          </Button>
        )}
      </div>
    </div>
  );
}
