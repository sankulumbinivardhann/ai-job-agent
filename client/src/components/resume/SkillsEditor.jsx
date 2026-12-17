import { useId, useState } from 'react';
import Button from '@/components/common/Button.jsx';
import ErrorMessage from '@/components/common/ErrorMessage.jsx';
import styles from './SkillsEditor.module.scss';
import Icon from '@/components/common/Icon.jsx';

const MAX_SKILLS = 60;
const MAX_SKILL_LENGTH = 60;

const sameList = (a, b) => a.length === b.length && a.every((v, i) => v === b[i]);

/**
 * Editable view of the extracted profile: skill chips + years of experience.
 * Remount it (via `key`) when a new resume is uploaded to reset local edits.
 */
export default function SkillsEditor({ profile, onSave }) {
  const ids = { input: useId(), years: useId(), help: useId() };
  const [skills, setSkills] = useState(profile.skills);
  const [years, setYears] = useState(String(profile.experienceYears ?? 0));
  const [draft, setDraft] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(null);
  const [notice, setNotice] = useState('');

  const yearsNumber = Number(years);
  const yearsValid = years.trim() !== '' && Number.isFinite(yearsNumber) && yearsNumber >= 0 && yearsNumber <= 60;
  const dirty = !sameList(skills, profile.skills) || yearsNumber !== profile.experienceYears;

  const addSkills = (raw) => {
    const incoming = raw
      .split(',')
      .map((s) => s.replace(/\s+/g, ' ').trim().slice(0, MAX_SKILL_LENGTH))
      .filter(Boolean);
    if (!incoming.length) return;
    setSkills((current) => {
      const seen = new Set(current.map((s) => s.toLowerCase()));
      const next = [...current];
      for (const skill of incoming) {
        if (next.length >= MAX_SKILLS) break;
        if (!seen.has(skill.toLowerCase())) {
          seen.add(skill.toLowerCase());
          next.push(skill);
        }
      }
      return next;
    });
    setDraft('');
    setNotice('');
  };

  const removeSkill = (skill) => {
    setSkills((current) => current.filter((s) => s !== skill));
    setNotice(`Removed ${skill}`);
  };

  const onKeyDown = (e) => {
    if (e.key === 'Enter' || e.key === ',') {
      e.preventDefault();
      addSkills(draft);
    } else if (e.key === 'Backspace' && !draft && skills.length) {
      removeSkill(skills[skills.length - 1]);
    }
  };

  const handleSave = async () => {
    setSaving(true);
    setError(null);
    try {
      await onSave({ skills, experienceYears: yearsNumber });
      setNotice('Profile saved');
    } catch (err) {
      setError(err);
    } finally {
      setSaving(false);
    }
  };

  const reset = () => {
    setSkills(profile.skills);
    setYears(String(profile.experienceYears ?? 0));
    setDraft('');
    setError(null);
    setNotice('');
  };

  return (
    <div className={styles.editor}>
      <div className={styles.field}>
        <label htmlFor={ids.input} className={styles.label}>
          Skills <span className={styles.count}>({skills.length})</span>
        </label>
        <ul role="list" className={styles.chips} aria-label="Your skills">
          {skills.map((skill) => (
            <li key={skill} className={styles.chip}>
              <span>{skill}</span>
              <button type="button" onClick={() => removeSkill(skill)} aria-label={`Remove ${skill}`}>
                <Icon name="close" size={14} />
              </button>
            </li>
          ))}
        </ul>
        <input
          id={ids.input}
          className={styles.input}
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={onKeyDown}
          onBlur={() => addSkills(draft)}
          placeholder={skills.length >= MAX_SKILLS ? 'Skill limit reached' : 'Add a skill and press Enter'}
          disabled={skills.length >= MAX_SKILLS}
          maxLength={MAX_SKILL_LENGTH * 3}
          aria-describedby={ids.help}
        />
        <p id={ids.help} className={styles.help}>
          Separate several skills with commas. These are used to match and score jobs.
        </p>
      </div>

      <div className={styles.field}>
        <label htmlFor={ids.years} className={styles.label}>
          Years of experience
        </label>
        <input
          id={ids.years}
          type="number"
          inputMode="decimal"
          min="0"
          max="60"
          step="0.5"
          className={`${styles.input} ${styles.years}`}
          value={years}
          onChange={(e) => setYears(e.target.value)}
          aria-invalid={!yearsValid}
        />
      </div>

      {profile.summary && (
        <div className={styles.field}>
          <p className={styles.label}>Summary</p>
          <p className={styles.summary}>{profile.summary}</p>
        </div>
      )}

      {profile.pastRoles?.length > 0 && (
        <div className={styles.field}>
          <p className={styles.label}>Past roles</p>
          <ul className={styles.roles}>
            {profile.pastRoles.map((role) => (
              <li key={role}>{role}</li>
            ))}
          </ul>
        </div>
      )}

      {error && <ErrorMessage title="Couldn't save" error={error} />}

      <div className={styles.footer}>
        <p className={styles.notice} role="status" aria-live="polite">
          {notice}
        </p>
        <div className={styles.buttons}>
          <Button variant="ghost" size="sm" onClick={reset} disabled={!dirty || saving}>
            Reset
          </Button>
          <Button size="sm" onClick={handleSave} disabled={!dirty || !yearsValid} isLoading={saving}>
            Save changes
          </Button>
        </div>
      </div>
    </div>
  );
}
