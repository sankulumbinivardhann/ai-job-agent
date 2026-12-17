import { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router';
import { disconnectDocs, docsConnectUrl, exportCoverLetter, generateCoverLetter, getCoverLetter, updateCoverLetter } from '@/api/coverLetters.api.js';
import { useAuth } from '@/hooks/useAuth.js';
import { formatDate, formatRelative } from '@/utils/formatters.js';
import PageContainer from '@/components/layout/PageContainer.jsx';
import CoverLetterEditor from '@/components/coverLetter/CoverLetterEditor.jsx';
import Button from '@/components/common/Button.jsx';
import Loader from '@/components/common/Loader.jsx';
import ErrorMessage from '@/components/common/ErrorMessage.jsx';
import styles from './CoverLetter.module.scss';
import Icon from '@/components/common/Icon.jsx';

const DOCS_RESULT_MESSAGES = {
  failed: "Google Docs wasn't connected. You can try again whenever you like.",
  mismatch: 'Please allow Google Docs access with the same Google account you signed in with.',
};

async function copyText(text, fallbackEl) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    // Older browsers / insecure contexts: copy via a selection
    if (!fallbackEl) return false;
    fallbackEl.select();
    return document.execCommand('copy');
  }
}

export default function CoverLetter() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const { user, refreshUser } = useAuth();

  const [letter, setLetter] = useState(null);
  const [draft, setDraft] = useState('');
  const [loadError, setLoadError] = useState(null);
  const [busy, setBusy] = useState(null); // 'save' | 'export' | 'regenerate' | 'connect' | 'disconnect'
  const [actionError, setActionError] = useState(null);
  const [notice, setNotice] = useState(null); // { text, link? }
  const [askConnect, setAskConnect] = useState(false);
  const [confirmRegenerate, setConfirmRegenerate] = useState(false);
  const autoExported = useRef(false);
  const editorWrap = useRef(null);

  const dirty = Boolean(letter) && draft !== letter.content;

  const load = useCallback(async () => {
    setLoadError(null);
    setLetter(null);
    try {
      const data = await getCoverLetter(id);
      setLetter(data);
      setDraft(data.content);
    } catch (err) {
      setLoadError(err);
    }
  }, [id]);

  useEffect(() => {
    setNotice(null);
    setActionError(null);
    setAskConnect(false);
    setConfirmRegenerate(false);
    load();
  }, [load]);

  // Warn before closing the tab with unsaved edits
  useEffect(() => {
    if (!dirty) return undefined;
    const warn = (e) => e.preventDefault();
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [dirty]);

  const save = useCallback(async () => {
    if (!dirty) return letter;
    setBusy('save');
    setActionError(null);
    try {
      const updated = await updateCoverLetter(id, draft);
      setLetter(updated);
      setDraft(updated.content);
      return updated;
    } catch (err) {
      setActionError(err);
      throw err;
    } finally {
      setBusy(null);
    }
  }, [dirty, draft, id, letter]);

  const runExport = useCallback(async () => {
    setNotice(null);
    setActionError(null);
    try {
      await save();
    } catch {
      return;
    }
    setBusy('export');
    try {
      const updated = await exportCoverLetter(id);
      setLetter(updated);
      setNotice({ text: 'Exported to Google Docs.', link: updated.googleDocUrl });
    } catch (err) {
      if (err.code === 'DOCS_NOT_CONNECTED') {
        setAskConnect(true);
        refreshUser();
      } else {
        setActionError(err);
      }
    } finally {
      setBusy(null);
    }
  }, [id, refreshUser, save]);

  // Back from Google's consent screen: ?docs=connected|failed|mismatch
  const docsResult = searchParams.get('docs');
  useEffect(() => {
    if (!docsResult || !letter) return;
    setSearchParams({}, { replace: true });
    if (docsResult === 'connected') {
      refreshUser();
      if (!autoExported.current) {
        autoExported.current = true;
        runExport();
      }
    } else {
      setActionError({ message: DOCS_RESULT_MESSAGES[docsResult] ?? DOCS_RESULT_MESSAGES.failed });
    }
  }, [docsResult, letter, refreshUser, runExport, setSearchParams]);

  const onExportClick = () => {
    if (user?.googleDocsConnected) runExport();
    else setAskConnect(true);
  };

  const connectDocs = async () => {
    try {
      await save();
    } catch {
      return;
    }
    setBusy('connect');
    window.location.assign(docsConnectUrl(id));
  };

  const onDisconnect = async () => {
    setBusy('disconnect');
    setActionError(null);
    try {
      await disconnectDocs();
      await refreshUser();
      setNotice({ text: 'Google Docs disconnected. JobAgent no longer has access to your Drive.' });
    } catch (err) {
      setActionError(err);
    } finally {
      setBusy(null);
    }
  };

  const onCopy = async () => {
    const copied = await copyText(draft, editorWrap.current?.querySelector('textarea'));
    setNotice({ text: copied ? 'Copied to clipboard.' : 'Copy failed. Select the text and copy it manually.' });
  };

  const regenerate = async () => {
    setBusy('regenerate');
    setActionError(null);
    setConfirmRegenerate(false);
    try {
      const fresh = await generateCoverLetter(letter.jobId);
      navigate(`/letters/${fresh.id}`);
    } catch (err) {
      setActionError(err);
    } finally {
      setBusy(null);
    }
  };

  if (loadError) {
    return (
      <PageContainer title="Cover letter">
        <ErrorMessage title="Couldn't load this cover letter" error={loadError} onRetry={load} />
      </PageContainer>
    );
  }
  if (!letter) {
    return (
      <PageContainer title="Cover letter">
        <Loader label="Loading cover letter…" />
      </PageContainer>
    );
  }

  const job = letter.job;
  const subtitle = job ? `${job.role} · ${job.company}` : 'Job no longer available';

  return (
    <PageContainer
      title="Cover letter"
      subtitle={subtitle}
      documentTitle={job ? `Cover letter: ${job.company}` : 'Cover letter'}
      actions={
        job && (
          <Button variant="ghost" size="sm" to={`/search/${job.searchId}/results`} icon={<Icon name="arrowLeft" />}>
            Back to results
          </Button>
        )
      }
    >
      <div className={styles.layout}>
        <aside className={styles.sidebar} aria-label="Letter actions">
          <div className={styles.card}>
            <p className={styles.version}>
              Draft {letter.version} · <span title={formatDate(letter.updatedAt)}>edited {formatRelative(letter.updatedAt)}</span>
            </p>
            <p className={dirty ? styles.unsaved : styles.saved} role="status">
              {dirty ? 'Unsaved changes' : 'All changes saved'}
            </p>

            <div className={styles.buttons}>
              <Button onClick={() => save().catch(() => {})} isLoading={busy === 'save'} disabled={!dirty || Boolean(busy)} fullWidth>
                Save
              </Button>
              {dirty && (
                <Button variant="ghost" size="sm" onClick={() => setDraft(letter.content)} disabled={Boolean(busy)} fullWidth>
                  Discard changes
                </Button>
              )}
              <Button variant="secondary" onClick={onCopy} disabled={!draft.trim()} fullWidth>
                Copy text
              </Button>
              <Button variant="secondary" onClick={onExportClick} isLoading={busy === 'export'} disabled={Boolean(busy) || !draft.trim()} fullWidth>
                Export to Google Docs
              </Button>
            </div>

            {askConnect && (
              <div className={styles.connect} role="group" aria-label="Connect Google Docs">
                <p>
                  To export, allow JobAgent to create documents in your Google Drive. It can only see the files it creates.
                </p>
                <div className={styles.row}>
                  <Button size="sm" onClick={connectDocs} isLoading={busy === 'connect'}>
                    Continue to Google
                  </Button>
                  <Button size="sm" variant="ghost" onClick={() => setAskConnect(false)} disabled={busy === 'connect'}>
                    Cancel
                  </Button>
                </div>
              </div>
            )}

            <div aria-live="polite">
              {notice && (
                <p className={styles.notice}>
                  {notice.text}{' '}
                  {notice.link && (
                    <a href={notice.link} target="_blank" rel="noopener noreferrer">
                      Open in Google Docs <Icon name="external" size={14} />
                      <span className="visually-hidden"> (opens in a new tab)</span>
                    </a>
                  )}
                </p>
              )}
            </div>
            {actionError && <ErrorMessage title="Something went wrong" error={actionError} />}

            {letter.googleDocUrl && !notice?.link && (
              <p className={styles.meta}>
                Last exported {formatRelative(letter.exportedAt)} ·{' '}
                <a href={letter.googleDocUrl} target="_blank" rel="noopener noreferrer">
                  Open doc <Icon name="external" size={14} />
                  <span className="visually-hidden"> (opens in a new tab)</span>
                </a>
              </p>
            )}
            {user?.googleDocsConnected && (
              <p className={styles.meta}>
                Google Docs connected ·{' '}
                <button type="button" className={styles.linkButton} onClick={onDisconnect} disabled={Boolean(busy)}>
                  Disconnect
                </button>
              </p>
            )}
          </div>

          <div className={styles.card}>
            {confirmRegenerate ? (
              <div role="group" aria-label="Confirm new draft">
                <p className={styles.confirmText}>
                  Write a fresh draft with AI? This one stays saved as draft {letter.version}
                  {dirty ? ', without your unsaved changes' : ''}.
                </p>
                <div className={styles.row}>
                  <Button size="sm" onClick={regenerate}>
                    Write new draft
                  </Button>
                  <Button size="sm" variant="ghost" onClick={() => setConfirmRegenerate(false)}>
                    Cancel
                  </Button>
                </div>
              </div>
            ) : (
              <Button variant="secondary" onClick={() => setConfirmRegenerate(true)} isLoading={busy === 'regenerate'} disabled={Boolean(busy) || !job} fullWidth>
                {busy === 'regenerate' ? 'Writing a new draft…' : 'New AI draft'}
              </Button>
            )}
            {job?.applyUrl && (
              <a href={job.applyUrl} target="_blank" rel="noopener noreferrer" className={styles.apply}>
                Open the job posting <Icon name="external" size={14} />
                <span className="visually-hidden"> (opens in a new tab)</span>
              </a>
            )}
          </div>
          <p className={styles.reminder}>Review the letter before sending: AI drafts can get details wrong.</p>
        </aside>

        <div className={styles.main} ref={editorWrap}>
          <CoverLetterEditor value={draft} onChange={setDraft} onSave={() => save().catch(() => {})} disabled={busy === 'regenerate'} />
        </div>
      </div>
    </PageContainer>
  );
}
