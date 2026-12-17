import PageContainer from '@/components/layout/PageContainer.jsx';
import EmptyState from '@/components/common/EmptyState.jsx';
import Button from '@/components/common/Button.jsx';
import { useAuth } from '@/hooks/useAuth.js';
import Icon from '@/components/common/Icon.jsx';

export default function NotFound() {
  const { isAuthenticated } = useAuth();
  return (
    <PageContainer documentTitle="Page not found">
      <EmptyState
        icon={<Icon name="compass" />}
        title="Page not found"
        description="The page you're looking for doesn't exist or was moved."
        action={<Button to={isAuthenticated ? '/dashboard' : '/'}>{isAuthenticated ? 'Go to dashboard' : 'Go home'}</Button>}
      />
    </PageContainer>
  );
}
