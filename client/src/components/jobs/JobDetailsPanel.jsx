import { useEffect, useId, useState } from 'react';
import { useNavigate } from 'react-router';
import { getJob } from '@/api/jobs.api.js';
import { saveJob, unsaveJob } from '@/api/savedJobs.api.js';
import { generateCoverLetter } from '@/api/coverLetters.api.js';
import { formatDate, formatSalary } from '@/utils/formatters.js';
import Modal from '@/components/common/Modal.jsx';
import Button from '@/components/common/Button.jsx';
import Loader from '@/components/common/Loader.jsx';
import ErrorMessage from '@/components/common/ErrorMessage.jsx';
import MatchBadge from './MatchBadge.jsx';
import SourceBadge from './SourceBadge.jsx';
import SkillChips from './SkillChips.jsx';
import styles from './JobDetailsPanel.module.scss';
import Icon from '@/components/common/Icon.jsx';

const DESCRIPTION_PREVIEW_CHARS = 700;

/**
 * Full job details in an accessible side panel (full screen on mobile).
 * `job` is the card data, shown instantly while the full record loads.
 */
export default function JobDetailsPanel({ job: cardJob, onClose, onSavedChange }) {
  const titleId = useId();
  const descriptionId = useId();
  const [job, setJob] = useState(cardJob);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [expanded, setExpanded] = useState(false);
  const [saving, setSaving] = useState(false);
  const [actionError, setActionError] = useState(null);
  const [askApplied, setAskApplied] = useState(false);
  const [drafting, setDrafting] = useState(false);
  const navigate = useNavigate();

  useEffect(() => {
    let active = true;
    getJob(cardJob.id)
      .then((full) => active && setJob(full))
      .catch((err) => active && setError(err))
      .finally(() => active && setLoading(false));
    return () => {
      active = false;
    };
  }, [cardJob.id]);

  const updateSaved = (saved) => {
    setJob((j) => ({ ...j, saved }));
    onSavedChange?.(job.id, saved);
  };

  const toggleSave = async () => {
    setSaving(true);
    setActionError(null);
    try {
      if (job.saved) {
        await unsaveJob(job.saved.id);
        updateSaved(null);
      } else {
        const saved = await saveJob(job.id);
        updateSaved({ id: saved.id, status: saved.status, appliedAt: saved.appliedAt });
      }
    } catch (err) {
      setActionError(err);
    } finally {
      setSaving(false);
    }
  };

  // "Did you apply?" → Yes: save (if needed) and mark as applied in one request
  const confirmApplied = async () => {
    setSaving(true);
    setActionError(null);
    try {
      const saved = await saveJob(job.id, 'applied');
      updateSaved({ id: saved.id, status: saved.status, appliedAt: saved.appliedAt });
      setAskApplied(false);
    } catch (err) {
      setActionError(err);
    } finally {
      setSaving(false);
    }
  };

  // One Gemini call (takes a few seconds), then open the editor
  const draftLetter = async () => {
    setDrafting(true);
    setActionError(null);
    try {
      const letter = await generateCoverLetter(job.id);
      navigate(`/letters/${letter.id}`);
    } catch (err) {
      setActionError(err);
      setDrafting(false);
    }
  };

  const match = job.match ?? {};
  const description = job.description ?? '';
  const longDescription = description.length > DESCRIPTION_PREVIEW_CHARS;
  const applied = job.saved?.status && job.saved.status !== 'saved';

  return (
    <Modal open onClose={onClose} labelledBy={titleId} variant="side">
      <header className={styles.header}>
        <div className={styles.headerTop}>
          {job.companyLogo && (
            <img
              src={job.companyLogo}
              alt=""
              className={styles.logo}
              width="48"
              height="48"
              referrerPolicy="no-referrer"
              onError={(e) => {
                e.currentTarget.style.display = 'none';
              }}
            />
          )}
          <div className={styles.titleBlock}>
            <h2 id={titleId}>{job.role}</h2>
            <p className={styles.company}>{job.company}</p>
          </div>
          <button type="button" className={styles.close} onClick={onClose} aria-label="Close job details" data-autofocus>
            <Icon name="close" size={20} />
          </button>
        </div>
        <dl className={styles.facts}>
          <div>
            <dt>Location</dt>
            <dd>{job.location || 'Not specified'}</dd>
          </div>
          <div>
            <dt>Posted</dt>
            <dd>{formatDate(job.postedAt) || 'Unknown'}</dd>
          </div>
          <div>
            <dt>Salary</dt>
            <dd>{formatSalary(job.salary)}</dd>
          </div>
        </dl>
        <div className={styles.badges}>
          <MatchBadge score={match.score} size="lg" />
          <SourceBadge source={job.source} postedAt={job.postedAt} />
        </div>
      </header>

      <div className={styles.body}>
        <section aria-labelledby={`${titleId}-why`}>
          <h3 id={`${titleId}-why`}>Why this match</h3>
          <p>{match.reason || 'No explanation available.'}</p>
          {match.method === 'keyword' && <p className={styles.hint}>Estimated from skill keywords because AI scoring was unavailable.</p>}
        </section>

        {(match.matchedSkills?.length > 0 || match.missingSkills?.length > 0) && (
          <section aria-labelledby={`${titleId}-skills`}>
            <h3 id={`${titleId}-skills`}>Skills</h3>
            <div className={styles.skills}>
              <SkillChips skills={match.matchedSkills} variant="matched" label="Skills you have" />
              <SkillChips skills={match.missingSkills} variant="missing" label="Skills you're missing" />
            </div>
          </section>
        )}

        {match.summary?.length > 0 && (
          <section aria-labelledby={`${titleId}-summary`}>
            <h3 id={`${titleId}-summary`}>Job summary</h3>
            <ul className={styles.bullets}>
              {match.summary.map((point) => (
                <li key={point}>{point}</li>
              ))}
            </ul>
          </section>
        )}

        <section aria-labelledby={`${titleId}-desc`}>
          <h3 id={`${titleId}-desc`}>Full description</h3>
          {loading && <Loader label="Loading description…" />}
          {error && <ErrorMessage title="Couldn't load the full job" error={error} />}
          {!loading && !error && (
            <>
              {/* Plain text only: job descriptions are untrusted third-party content */}
              <p id={descriptionId} className={`${styles.description} ${longDescription && !expanded ? styles.collapsed : ''}`}>
                {description || 'No description provided.'}
              </p>
              {longDescription && (
                <button
                  type="button"
                  className={styles.more}
                  aria-expanded={expanded}
                  aria-controls={descriptionId}
                  onClick={() => setExpanded((v) => !v)}
                >
                  {expanded ? 'Show less' : 'Show more'}
                </button>
              )}
            </>
          )}
        </section>
      </div>

      <footer className={styles.footer}>
        {actionError && <ErrorMessage title="Something went wrong" error={actionError} />}

        {askApplied ? (
          <div className={styles.applyPrompt} role="group" aria-label="Did you apply?">
            <p>Did you apply?</p>
            <div className={styles.row}>
              <Button size="sm" onClick={confirmApplied} isLoading={saving}>
                Yes, mark as applied
              </Button>
              <Button size="sm" variant="ghost" onClick={() => setAskApplied(false)} disabled={saving}>
                Not yet
              </Button>
            </div>
          </div>
        ) : (
          <div className={styles.row}>
            <Button
              variant="secondary"
              size="sm"
              onClick={toggleSave}
              isLoading={saving}
              aria-pressed={Boolean(job.saved)}
              icon={<Icon name="star" filled={Boolean(job.saved)} />}
            >
              {job.saved ? 'Saved' : 'Save'}
            </Button>
            {job.coverLetterId ? (
              <Button variant="secondary" size="sm" to={`/letters/${job.coverLetterId}`} icon={<Icon name="document" />}>
                Open cover letter
              </Button>
            ) : (
              <Button
                variant="secondary"
                size="sm"
                onClick={draftLetter}
                isLoading={drafting}
                disabled={loading || Boolean(error)}
                icon={<Icon name="pen" />}
              >
                {drafting ? 'Drafting…' : 'Draft cover letter'}
              </Button>
            )}
            {applied && (
              <p className={styles.appliedNote} role="status">
                {job.saved.status === 'applied'
                  ? `Applied${job.saved.appliedAt ? ` on ${formatDate(job.saved.appliedAt)}` : ''}`
                  : `Status: ${job.saved.status}`}
              </p>
            )}
          </div>
        )}

        <a
          href={job.applyUrl}
          target="_blank"
          rel="noopener noreferrer"
          className={styles.apply}
          onClick={() => !applied && setAskApplied(true)}
        >
          Click here to apply <Icon name="external" size={18} />
          <span className="visually-hidden"> (opens the original job page in a new tab)</span>
        </a>
      </footer>
    </Modal>
  );
}
