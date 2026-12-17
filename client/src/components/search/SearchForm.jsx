import { useId, useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { startSearch } from '@/api/search.api.js';
import Button from '@/components/common/Button.jsx';
import ErrorMessage from '@/components/common/ErrorMessage.jsx';
import styles from './SearchForm.module.scss';

function validate({ role, location, experienceYears }) {
  const errors = {};
  if (role.trim().length < 2) errors.role = 'Enter the role you want, e.g. "Node.js Developer".';
  if (location.trim().length < 2) errors.location = 'Enter a city or "Remote".';
  const years = Number(experienceYears);
  if (experienceYears === '' || !Number.isFinite(years) || years < 0 || years > 60) errors.experienceYears = 'Enter 0 to 60 years.';
  return errors;
}

export default function SearchForm({ defaultRole = '', defaultExperience = 0 }) {
  const ids = { role: useId(), location: useId(), years: useId() };
  const navigate = useNavigate();
  const [values, setValues] = useState({ role: defaultRole, location: '', experienceYears: String(defaultExperience) });
  const [errors, setErrors] = useState({});
  const [submitting, setSubmitting] = useState(false);
  const [serverError, setServerError] = useState(null);

  const update = (field) => (e) => setValues((v) => ({ ...v, [field]: e.target.value }));

  const onSubmit = async (e) => {
    e.preventDefault();
    const found = validate(values);
    setErrors(found);
    if (Object.keys(found).length) return;

    setSubmitting(true);
    setServerError(null);
    try {
      const searchId = await startSearch({
        role: values.role.trim(),
        location: values.location.trim(),
        experienceYears: Number(values.experienceYears),
      });
      navigate(`/search/${searchId}`);
    } catch (err) {
      setServerError(err);
      setSubmitting(false);
    }
  };

  const runningId = serverError?.code === 'SEARCH_ALREADY_RUNNING' ? serverError.details?.searchId : null;

  const field = (key, id, label, input) => (
    <div className={styles.field}>
      <label htmlFor={id}>{label}</label>
      {input}
      {errors[key] && (
        <p id={`${id}-error`} className={styles.fieldError}>
          {errors[key]}
        </p>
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
          'location',
          ids.location,
          'Location',
          <input
            id={ids.location}
            value={values.location}
            onChange={update('location')}
            placeholder="e.g. Bangalore or Remote"
            maxLength={100}
            autoComplete="address-level2"
            aria-invalid={Boolean(errors.location)}
            aria-describedby={errors.location ? `${ids.location}-error` : undefined}
          />,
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
        <p className={styles.note}>The agent plans searches from your resume and scores every job it finds. It never applies for you.</p>
        <Button type="submit" isLoading={submitting}>
          Find jobs
        </Button>
      </div>
    </form>
  );
}
