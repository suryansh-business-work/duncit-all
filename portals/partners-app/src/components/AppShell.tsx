import type { ReactNode } from 'react';
import { useNavigate } from 'react-router';
import { useUserData } from '@duncit/user-context';
import { useFeatureFlag, useProductVisibility } from '@duncit/app-settings';
import { AppShell as ShellAppShell } from '@duncit/shell';
import { appConfig, buildNav } from '../config/app-config';
import { activeSection } from '../config/partner-sections';
import { clearToken } from '../lib/session';
import LearningHeaderButton from './LearningHeaderButton';
import StudioSwitcher from './studio/StudioSwitcher';
import { useActiveStudio } from './studio/useActiveStudio';
import { AUTO_PODS_OPTION_KEY, useAutoPodsWaiting } from './studio/useAutoPodsWaiting';
import { useStudioFlags } from './studio/useStudioFlags';
import { useStudioSearch } from './studio/useStudioSearch';
import { REQUESTS_OPTION_KEY, useVenueRequestsWaiting } from './studio/useVenueRequestsWaiting';

/**
 * Thin adapter over the shared @duncit/shell chrome: wires this portal's
 * user-context + session into the one common header/sidebar/breadcrumbs.
 * Partners is a portal-gate-exempt surface (any authenticated user may sign in);
 * access is per area instead — buildNav() shows the grouped menu of the ONE studio the user is in
 * (the switcher picks among those they hold), and SectionGate keeps each
 * studio's routes to its role. The header search covers every studio they hold.
 */
export default function AppShell({ children }: Readonly<{ children: ReactNode }>) {
  const navigate = useNavigate();
  const { user, loading, logout: ctxLogout } = useUserData();
  const { visible: products } = useProductVisibility();
  // The Venue Studio lists its options in the sidebar; Auto Pods follows its flag there too.
  const autoPods = useFeatureFlag('auto_pods');
  // ONE studio's menu at a time; the switcher above it moves between them.
  const activeRole = useActiveStudio();
  const roles = user?.roles;
  // Workshop & Event Requests' red count, while the venue studio is the one open.
  const section = activeSection(roles, products, activeRole);
  const waiting = useVenueRequestsWaiting(section?.role === 'VENUE_OWNER');
  // Auto Pods' red count, in whichever Host, Venue or Club Admin studio is open.
  const autoPodsWaiting = useAutoPodsWaiting(section?.mode, autoPods);
  // A Studio option switched off in its staff console leaves the sidebar and the search.
  const flags = useStudioFlags();
  const { searchItems, rankSearch } = useStudioSearch(roles, products, autoPods, section?.mode ?? null, flags);

  const logout = () => {
    clearToken();
    ctxLogout();
    navigate('/login', { replace: true });
  };

  return (
    <ShellAppShell
      config={appConfig}
      nav={buildNav(roles, {
        products,
        activeRole,
        autoPods,
        badges: { [REQUESTS_OPTION_KEY]: waiting, [AUTO_PODS_OPTION_KEY]: autoPodsWaiting },
        flags,
      })}
      searchItems={searchItems}
      rankSearch={rankSearch}
      sidebarHeader={<StudioSwitcher roles={roles} products={products} active={activeRole} />}
      // Learning: each studio's how-to videos, one click from any page.
      headerActions={user ? <LearningHeaderButton /> : undefined}
      user={user ?? undefined}
      loading={loading}
      profileTo="/profile"
      onLogout={logout}
      // Email validation is a staff-console tool; the server refuses it here.
      emailValidation={false}
    >
      {children}
    </ShellAppShell>
  );
}
