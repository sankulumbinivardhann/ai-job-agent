import { useAuth } from '@/hooks/useAuth.js';
import { useResume } from '@/hooks/useResume.js';
import { updateProfile } from '@/api/resume.api.js';
import PageContainer from '@/components/layout/PageContainer.jsx';
import EmptyState from '@/components/common/EmptyState.jsx';
import Loader from '@/components/common/Loader.jsx';
import ErrorMessage from '@/components/common/ErrorMessage.jsx';
import ResumeUpload from '@/components/resume/ResumeUpload.jsx';
import SkillsEditor from '@/components/resume/SkillsEditor.jsx';
import SearchForm from '@/components/search/SearchForm.jsx';
import RecentSearches from '@/components/search/RecentSearches.jsx';
import styles from './Dashboard.module.scss';
import Icon from '@/components/common/Icon.jsx';

export default function Dashboard() {
  const { user } = useAuth();
  const { resume, setResume, status, error, reload } = useResume();
  const firstName = user?.name?.split(' ')[0];

  const saveProfile = async (changes) => setResume(await updateProfile(changes));

  return (
    <PageContainer
      title={firstName ? `Welcome, ${firstName}` : 'Dashboard'}
      documentTitle="Dashboard"
      subtitle="Upload your resume, tell the agent what you're looking for, and let it do the searching."
    >
      <div className={styles.grid}>
        <section className={`${styles.card} ${styles.resume}`} aria-labelledby="resume-title">
          <h2 id="resume-title">Your resume</h2>
          {status === 'loading' && <Loader label="Loading your resume…" />}
          {status === 'error' && <ErrorMessage title="Couldn't load your resume" error={error} onRetry={reload} />}
          {status === 'ready' && (
            <>
              <ResumeUpload resume={resume} onUploaded={setResume} onDeleted={() => setResume(null)} />
              {resume && <SkillsEditor key={resume.updatedAt} profile={resume.profile} onSave={saveProfile} />}
            </>
          )}
        </section>

        <section className={`${styles.card} ${styles.search}`} aria-labelledby="search-title">
          <h2 id="search-title">New search</h2>
          {resume ? (
            <SearchForm defaultRole={resume.profile.pastRoles[0]?.split(' at ')[0] ?? ''} defaultExperience={resume.profile.experienceYears} />
          ) : (
            <EmptyState
              compact
              icon={<Icon name="search" />}
              title="Add your resume first"
              description="Once your resume is in, choose a role, location and experience level to start the agent."
            />
          )}
        </section>

        <section className={`${styles.card} ${styles.recent}`} aria-labelledby="recent-title">
          <h2 id="recent-title">Recent searches</h2>
          <RecentSearches />
        </section>
      </div>
    </PageContainer>
  );
}
