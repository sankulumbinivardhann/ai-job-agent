import { useId, useRef, useState } from 'react';
import { deleteResume, resumeFileUrl, uploadResume } from '@/api/resume.api.js';
import { formatRelative } from '@/utils/formatters.js';
import Button from '@/components/common/Button.jsx';
import ErrorMessage from '@/components/common/ErrorMessage.jsx';
import styles from './ResumeUpload.module.scss';

const MAX_BYTES = 5 * 1024 * 1024;

function validateFile(file) {
  if (!file) return 'Please choose a file.';
  const isPdf = file.type === 'application/pdf' || /\.pdf$/i.test(file.name);
  if (!isPdf) return 'Only PDF files are supported.';
  if (file.size > MAX_BYTES) return 'This file is larger than 5 MB.';
  return null;
}

/**
 * Upload / replace / delete the resume. Shows upload progress, then a "reading" state
 * while the server extracts the profile with Gemini.
 */
export default function ResumeUpload({ resume, onUploaded, onDeleted }) {
  const inputId = useId();
  const inputRef = useRef(null);
  const [phase, setPhase] = useState('idle'); // idle | uploading | processing | deleting
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState(null);
  const [dragOver, setDragOver] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);

  const busy = phase !== 'idle';

  const handleFile = async (file) => {
    const problem = validateFile(file);
    if (problem) {
      setError(problem);
      return;
    }
    setError(null);
    setProgress(0);
    setPhase('uploading');
    try {
      const uploaded = await uploadResume(file, {
        onProgress: (pct) => {
          setProgress(pct);
          if (pct >= 100) setPhase('processing');
        },
      });
      onUploaded(uploaded);
    } catch (err) {
      setError(err);
    } finally {
      setPhase('idle');
      if (inputRef.current) inputRef.current.value = '';
    }
  };

  const handleDelete = async () => {
    setPhase('deleting');
    setError(null);
    try {
      await deleteResume();
      setConfirmDelete(false);
      onDeleted();
    } catch (err) {
      setError(err);
    } finally {
      setPhase('idle');
    }
  };

  const onDrop = (e) => {
    e.preventDefault();
    setDragOver(false);
    if (!busy) handleFile(e.dataTransfer.files?.[0]);
  };

  const fileInput = (
    <input
      ref={inputRef}
      id={inputId}
      type="file"
      accept="application/pdf,.pdf"
      className="visually-hidden"
      disabled={busy}
      onChange={(e) => handleFile(e.target.files?.[0])}
    />
  );

  const status =
    phase === 'uploading' ? (
      <div className={styles.status} role="status">
        <div className={styles.progress} aria-hidden="true">
          <span style={{ width: `${progress}%` }} />
        </div>
        <span>Uploading… {progress}%</span>
      </div>
    ) : phase === 'processing' ? (
      <div className={styles.status} role="status">
        <span className={styles.pulse} aria-hidden="true" />
        <span>Reading your resume and extracting your skills…</span>
      </div>
    ) : null;

  if (resume) {
    return (
      <div className={styles.wrapper}>
        <div className={styles.file}>
          <span className={styles.fileIcon} aria-hidden="true">
            PDF
          </span>
          <div className={styles.fileMeta}>
            <p className={styles.fileName} title={resume.originalName}>
              {resume.originalName}
            </p>
            <p className={styles.fileDate}>Updated {formatRelative(resume.updatedAt)}</p>
          </div>
        </div>

        {status}

        {confirmDelete ? (
          <div className={styles.confirm} role="group" aria-label="Confirm resume deletion">
            <p>Delete your resume and its extracted profile?</p>
            <div className={styles.actions}>
              <Button variant="danger" size="sm" onClick={handleDelete} isLoading={phase === 'deleting'}>
                Delete
              </Button>
              <Button variant="ghost" size="sm" onClick={() => setConfirmDelete(false)} disabled={busy}>
                Cancel
              </Button>
            </div>
          </div>
        ) : (
          <div className={styles.actions}>
            <Button variant="secondary" size="sm" href={resumeFileUrl} target="_blank" rel="noopener noreferrer">
              View PDF
            </Button>
            {fileInput}
            <label htmlFor={inputId} className={`${styles.labelButton} ${busy ? styles.disabled : ''}`}>
              Replace
            </label>
            <Button variant="ghost" size="sm" onClick={() => setConfirmDelete(true)} disabled={busy}>
              Delete
            </Button>
          </div>
        )}

        {error && <ErrorMessage title="Resume error" error={error} />}
      </div>
    );
  }

  return (
    <div className={styles.wrapper}>
      <div
        className={`${styles.dropzone} ${dragOver ? styles.dragOver : ''} ${busy ? styles.disabled : ''}`}
        onDragOver={(e) => {
          e.preventDefault();
          if (!busy) setDragOver(true);
        }}
        onDragLeave={() => setDragOver(false)}
        onDrop={onDrop}
      >
        {status ?? (
          <>
            <p className={styles.dropTitle}>Drag your resume here</p>
            <p className={styles.dropHint}>PDF only, up to 5 MB</p>
            {fileInput}
            <label htmlFor={inputId} className={styles.labelButtonPrimary}>
              Choose PDF
            </label>
          </>
        )}
      </div>
      {error && <ErrorMessage title="Upload failed" error={error} />}
    </div>
  );
}
