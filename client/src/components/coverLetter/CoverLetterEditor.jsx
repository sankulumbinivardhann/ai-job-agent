import { useEffect, useId, useRef } from 'react';
import styles from './CoverLetterEditor.module.scss';

export const MAX_LETTER_LENGTH = 10000;

const countWords = (text) => (text.trim() ? text.trim().split(/\s+/).length : 0);

/** Plain-text letter editor. Ctrl/Cmd+S triggers onSave. */
export default function CoverLetterEditor({ value, onChange, onSave, disabled = false, label = 'Cover letter text' }) {
  const id = useId();
  const hintId = useId();
  const ref = useRef(null);

  // Grow with the content so the whole letter is visible without an inner scrollbar
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${el.scrollHeight + 2}px`;
  }, [value]);

  const onKeyDown = (e) => {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
      e.preventDefault();
      onSave?.();
    }
  };

  const nearLimit = value.length > MAX_LETTER_LENGTH * 0.9;

  return (
    <div className={styles.editor}>
      <label htmlFor={id} className="visually-hidden">
        {label}
      </label>
      <textarea
        id={id}
        ref={ref}
        className={styles.textarea}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        onKeyDown={onKeyDown}
        maxLength={MAX_LETTER_LENGTH}
        disabled={disabled}
        spellCheck
        aria-describedby={hintId}
      />
      <p id={hintId} className={styles.meta}>
        <span>{countWords(value)} words</span>
        <span className={nearLimit ? styles.warn : undefined}>
          {value.length.toLocaleString()} / {MAX_LETTER_LENGTH.toLocaleString()} characters
        </span>
        <span className={styles.shortcut}>Ctrl + S to save</span>
      </p>
    </div>
  );
}
