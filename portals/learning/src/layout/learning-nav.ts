import type { AppNavItem, Translate } from '@duncit/shell';
import { portalName, portalPath, TEAM_PATH, UPLOADS_PATH } from '../lib/learning';
import type { StaffLearningPortal } from '../lib/types';

export interface LearningNavInput {
  /** The consoles the person may watch training for. */
  portals: readonly StaffLearningPortal[];
  /** Managers also get the team report and the video uploads. */
  manager: boolean;
  t: Translate;
}

/**
 * The sidebar: the dashboard, one entry per console the person may watch, and
 * for Learning managers the team report and the video uploads. Everyone else
 * does not see the manager entries at all (the server refuses them as well).
 */
export function buildLearningNav({ portals, manager, t }: LearningNavInput): AppNavItem[] {
  const nav: AppNavItem[] = [{ label: 'Dashboard', labelKey: 'shell.nav.dashboard', to: '/', icon: 'dashboard' }];
  if (portals.length > 0) {
    nav.push({
      label: 'My training',
      labelKey: 'learning.nav.training',
      icon: 'menuBook',
      children: portals.map((entry) => ({ label: portalName(t, entry), to: portalPath(entry.portal), icon: 'menuBook' })),
    });
  }
  if (manager) {
    nav.push(
      { label: 'Team progress', labelKey: 'learning.nav.team', to: TEAM_PATH, icon: 'groups' },
      {
        label: 'Settings',
        labelKey: 'learning.nav.settings',
        icon: 'settings',
        children: [{ label: 'Video uploads', labelKey: 'learning.nav.uploads', to: UPLOADS_PATH, icon: 'upload' }],
      },
    );
  }
  return nav;
}
