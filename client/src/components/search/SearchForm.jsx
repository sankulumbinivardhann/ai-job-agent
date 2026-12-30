import { useId, useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { startSearch } from '@/api/search.api.js';
import Button from '@/components/common/Button.jsx';
import ErrorMessage from '@/components/common/ErrorMessage.jsx';
import styles from './SearchForm.module.scss';

const MAX_LOCATIONS = 3;
const REMOTE_WORDS = /^(remote|anywhere|work from home|wfh)$/i;

// Adds the typed text (comma-separated) to the list, skipping "Remote" and duplicates.
function addLocations(list, text) {
  const next = [...list];
  for (const raw of text.split(',')) {
    const place = raw.trim().replace(/\s+/g, ' ');
    if (place.length < 2 || place.length > 50 || REMOTE_WORDS.test(place)) continue;
    if (next.some((l) => l.toLowerCase() === place.toLowerCase())) continue;
    if (next.length >= MAX_LOCATIONS) break;
    next.push(place);
  }
  return next;
}

function validate({ role, locations, experienceYears }) {
  const errors = {};
  if (role.trim().length < 2) errors.role = 'Enter the role you want, e.g. "Node.js Developer".';
  if (locations.length === 0) errors.locations = 'Add at least one city or country. Remote jobs are always included.';
  const years = Number(experienceYears);
  if (experienceYears === '' || !Number.isFinite(years) || years < 0 || years > 60) errors.experienceYears = 'Enter 0 to 60 years.';
  return errors;
}

export default function SearchForm({ defaultRole = '', defaultExperience = 0 }) {
  const ids = { role: useId(), location: useId(), years: useId() };
  const navigate = useNavigate();
  const [values, setValues] = useState({ role: defaultRole, locations: [], experienceYears: String(defaultExperience) });
  const [draft, setDraft] = useState(''); // location being typed, not yet a tag
  const [errors, setErrors] = useState({});
  const [submitting, setSubmitting] = useState(false);
  const [serverError, setServerError] = useState(null);

  const update = (field) => (e) => setValues((v) => ({ ...v, [field]: e.target.value }));
  const isFull = values.locations.length >= MAX_LOCATIONS;

  const commitDraft = () => {
    if (!draft.trim()) return;
    setValues((v) => ({ ...v, locations: addLocations(v.locations, draft) }));
    setDraft('');
    setErrors((e) => ({ ...e, locations: undefined }));
  };

  const onDraftChange = (e) => {
    const text = e.target.value;
    // A comma finishes a location, so "Pune, Chennai" can be typed or pasted in one go.
    if (text.includes(',')) {
      setValues((v) => ({ ...v, locations: addLocations(v.locations, text) }));
      setDraft('');
      setErrors((er) => ({ ...er, locations: undefined }));
    } else {
      setDraft(text);
    }
  };

  const onDraftKeyDown = (e) => {
    if (e.key === 'Enter') {
      e.preventDefault(); // add the tag instead of submitting the form
      commitDraft();
    } else if (e.key === 'Backspace' && !draft && values.locations.length) {
      setValues((v) => ({ ...v, locations: v.locations.slice(0, -1) }));
    }
  };

  const removeLocation = (place) => setValues((v) => ({ ...v, locations: v.locations.filter((l) => l !== place) }));

  const onSubmit = async (e) => {
    e.preventDefault();
    // Text still in the box counts, so "Bangalore" + Find jobs works without pressing Enter first.
    const locations = draft.trim() ? addLocations(values.locations, draft) : values.locations;
    const submitted = { ...values, locations };
    setValues(submitted);
    setDraft('');

    const found = validate(submitted);
    setErrors(found);
    if (Object.keys(found).length) return;

    setSubmitting(true);
    setServerError(null);
    try {
      const searchId = await startSearch({
        role: submitted.role.trim(),
        locations,
        experienceYears: Number(submitted.experienceYears),
      });
      navigate(`/search/${searchId}`);
    } catch (err) {
      setServerError(err);
      setSubmitting(false);
    }
  };

  const runningId = serverError?.code === 'SEARCH_ALREADY_RUNNING' ? serverError.details?.searchId : null;

  const field = (key, id, label, input, hint) => (
    <div className={styles.field}>
      <label htmlFor={id}>{label}</label>
      {input}
      {errors[key] ? (
        <p id={`${id}-error`} className={styles.fieldError}>
          {errors[key]}
        </p>
      ) : (
        hint && (
          <p id={`${id}-hint`} className={styles.hint}>
            {hint}
          </p>
        )
      )}
    </div>
  );

  return (
    <form className={styles.form} onSubmit={onSubmit} noValidate>
      <div className={styles.grid}>
        {field(
          'role',
          ids.role,
          'Target role',
          <input
            id={ids.role}
            value={values.role}
            onChange={update('role')}
            placeholder="e.g. Node.js Developer"
            maxLength={100}
            autoComplete="off"
            aria-invalid={Boolean(errors.role)}
            aria-describedby={errors.role ? `${ids.role}-error` : undefined}
          />,
        )}
        {field(
          'locations',
          ids.location,
          'Locations',
          <div className={styles.tagBox} data-invalid={Boolean(errors.locations) || undefined}>
            <ul className={styles.tags} aria-label="Locations to search">
              {values.locations.map((place) => (
                <li key={place} className={styles.tag}>
                  {place}
                  <button type="button" onClick={() => removeLocation(place)} aria-label={`Remove ${place}`}>
                    ×
                  </button>
                </li>
              ))}
              <li className={`${styles.tag} ${styles.tagFixed}`} title="Remote jobs are searched on every search">
                Remote · always included
              </li>
            </ul>
            <input
              id={ids.location}
              value={draft}
              onChange={onDraftChange}
              onKeyDown={onDraftKeyDown}
              onBlur={commitDraft}
              disabled={isFull}
              placeholder={isFull ? `Up to ${MAX_LOCATIONS} locations` : 'Type a city, press Enter'}
              maxLength={50}
              autoComplete="address-level2"
              aria-invalid={Boolean(errors.locations)}
              aria-describedby={errors.locations ? `${ids.location}-error` : `${ids.location}-hint`}
            />
          </div>,
          `Add up to ${MAX_LOCATIONS} cities or countries.`,
        )}
        {field(
          'experienceYears',
          ids.years,
          'Years of experience',
          <input
            id={ids.years}
            type="number"
            inputMode="decimal"
            min="0"
            max="60"
            step="0.5"
            value={values.experienceYears}
            onChange={update('experienceYears')}
            aria-invalid={Boolean(errors.experienceYears)}
            aria-describedby={errors.experienceYears ? `${ids.years}-error` : undefined}
          />,
        )}
      </div>

      {serverError && (
        <ErrorMessage title="Couldn't start the search" error={serverError}>
          {runningId && <Link to={`/search/${runningId}`}>View the running search</Link>}
        </ErrorMessage>
      )}

      <div className={styles.footer}>
        <p className={styles.note}>
          The agent searches each location plus remote jobs, and scores every job it finds. It never applies for you.
        </p>
        <Button type="submit" isLoading={submitting}>
          Find jobs
        </Button>
      </div>
    </form>
  );
}
