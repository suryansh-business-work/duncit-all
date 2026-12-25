import { useMemo, type ReactNode } from 'react';
import { useMatch, useNavigate } from 'react-router';
import { useQuery } from '@apollo/client/react';
import { AppShell, PageErrorBoundary, SearchExtraProvider, useTranslation, type PortalSession } from '@duncit/shell';
import { useUserData } from '@duncit/user-context';
import AddUploadButton from '../components/AddUploadButton';
import AskAiLauncher from '../components/AskAiLauncher';
import { appConfig } from '../config/app-config';
import { isLearningManager } from '../lib/learning';
import { STAFF_LEARNING_PORTALS } from '../lib/queries';
import { useVideoSearchSource } from '../search/useVideoSearchSource';
import type { StaffLearningPortalsData } from '../lib/types';
import { buildLearningNav } from './learning-nav';
import MiniPlayerClearance from './MiniPlayerClearance';
import PlaylistCrumbs from './PlaylistCrumbs';
import { UploadDefaultsProvider } from './uploadDefaults';

// Console keys as they appear in `/p/:portal`, so a crumb never reads "Crm" while the list of consoles loads.
const PORTAL_KEYS = ['crm', 'finance', 'support', 'marketing', 'onboarding', 'admin', 'partners'] as const;

/** The console's chrome with a sidebar that follows who is signed in: their consoles, and the manager entries only for managers. */
export default function LearningShell({ session, children }: Readonly<{ session: PortalSession; children: ReactNode }>) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { user, loading, logout } = useUserData();
  const { data } = useQuery<StaffLearningPortalsData>(STAFF_LEARNING_PORTALS);
  const portals = data?.staffLearningPortals;
  const manager = isLearningManager(user?.roles);
  const nav = useMemo(() => buildLearningNav({ portals: portals ?? [], manager, t }), [portals, manager, t]);
  const videoSearch = useVideoSearchSource();
  const onPlaylist = useMatch('/p/:portal/list/:slug') !== null;
  const crumbs = useMemo(
    () => ({
      ...Object.fromEntries(PORTAL_KEYS.map((key) => [key, t(`learning.portals.${key}`)])),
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
      <SearchExtraProvider value={videoSearch}>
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
          compactPhoneHeader
          headerActions={
            manager ? (
              <PageErrorBoundary>
                <AddUploadButton />
              </PageErrorBoundary>
            ) : undefined
          }
        >
          {children}
          {onPlaylist && <PlaylistCrumbs />}
          <MiniPlayerClearance />
          <PageErrorBoundary>
            <AskAiLauncher />
          </PageErrorBoundary>
        </AppShell>
      </SearchExtraProvider>
    </UploadDefaultsProvider>
  );
}
