import type { ReactNode } from 'react';
import { Navigate, useLocation } from 'react-router';
import { PortalAppShell } from '@duncit/shell';
import { useUserData } from '@duncit/user-context';
import { appConfig } from '../config/app-config';
import { SIMULATOR_NAV } from '../config/simulator-nav';
import { isTechSeat } from '../lib/roles';
import { clearToken, hasAppAccess } from '../lib/session';
import { SIMULATOR_PATHS, SIMULATOR_ROOT } from '../pages/app-web-simulator/shared/paths';

/** What somebody who is here for the simulator alone may open. The server refuses the rest anyway. */
const SIMULATOR_ONLY = [SIMULATOR_ROOT, '/profile'];
const SIMULATOR_ONLY_NAV = [SIMULATOR_NAV];

/**
 * The shared console chrome with this portal's config and session. The
 * session gate, sign-out, header, sidebar and breadcrumbs are the shell's
 * PortalAppShell — the wiring every console used to copy.
 */
export default function AppShell({ children }: Readonly<{ children: ReactNode }>) {
  const { user } = useUserData();
  const { pathname } = useLocation();
  // Until the account has loaded nobody's sidebar is cut down, so a Tech Manager never sees it shrink and grow.
  const wholeConsole = !user || isTechSeat(user.roles);
  const inside = SIMULATOR_ONLY.some((root) => pathname.startsWith(root));
  return (
    <PortalAppShell
      config={appConfig}
      nav={wholeConsole ? appConfig.nav : SIMULATOR_ONLY_NAV}
      clearToken={clearToken}
      hasAppAccess={hasAppAccess}
      profileTo="/profile"
    >
      {wholeConsole || inside ? children : <Navigate to={SIMULATOR_PATHS.overview} replace />}
    </PortalAppShell>
  );
}
