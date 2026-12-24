import { useMemo, type ReactNode } from 'react';
import { useNavigate } from 'react-router';
import { useQuery } from '@apollo/client/react';
import { AppShell, PageErrorBoundary, useTranslation, type PortalSession } from '@duncit/shell';
import { useUserData } from '@duncit/user-context';
import AddUploadButton from '../components/AddUploadButton';
import AskAiLauncher from '../components/AskAiLauncher';
import { appConfig } from '../config/app-config';
import { isLearningManager } from '../lib/learning';
import { STAFF_LEARNING_PORTALS } from '../lib/queries';
import type { StaffLearningPortalsData } from '../lib/types';
import { buildLearningNav } from './learning-nav';
import { UploadDefaultsProvider } from './uploadDefaults';

/** The console's chrome with a sidebar that follows who is signed in: their consoles, and the manager entries only for managers. */
export default function LearningShell({ session, children }: Readonly<{ session: PortalSession; children: ReactNode }>) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { user, loading, logout } = useUserData();
  const { data } = useQuery<StaffLearningPortalsData>(STAFF_LEARNING_PORTALS);
  const portals = data?.staffLearningPortals;
  const manager = isLearningManager(user?.roles);
  const nav = useMemo(() => buildLearningNav({ portals: portals ?? [], manager, t }), [portals, manager, t]);
  const crumbs = useMemo(
    () => ({
      p: t('learning.nav.training'),
      list: t('learning.nav.playlists'),
      watch: t('learning.nav.watch'),
      team: t('learning.nav.team'),
      settings: t('learning.nav.settings'),
      uploads: t('learning.nav.uploads'),
    }),
    [t],
  );

  const signOut = () => {
    session.clearToken();
    logout();
    navigate('/login', { replace: true });
  };

  return (
    <UploadDefaultsProvider>
      <AppShell
        config={appConfig}
        nav={nav}
        breadcrumbLabelMap={crumbs}
        user={user ?? undefined}
        loading={loading}
        hasAccess={user ? session.hasAppAccess(user.roles) : undefined}
        onDenied={session.clearToken}
        profileTo="/profile"
        onLogout={signOut}
        headerActions={
          manager ? (
            <PageErrorBoundary>
              <AddUploadButton />
            </PageErrorBoundary>
          ) : undefined
        }
      >
        {children}
        <PageErrorBoundary>
          <AskAiLauncher />
        </PageErrorBoundary>
      </AppShell>
    </UploadDefaultsProvider>
  );
}
