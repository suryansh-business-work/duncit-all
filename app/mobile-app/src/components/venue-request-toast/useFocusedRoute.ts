import { useEffect, useState } from 'react';

import { navigationRef } from '@/navigation/navigationRef';

/** The root stack route that draws the bottom tabs, in the member app and the studio apps. */
const TABS_ROUTE = 'Home';

/** The focused screen, and whether the bottom tab bar is under it — read from outside any navigator. */
export function useFocusedRoute(): { name: string; onTabs: boolean } {
  const [, setChanges] = useState(0);
  useEffect(() => navigationRef.addListener('state', () => setChanges((count) => count + 1)), []);

  if (!navigationRef.isReady()) return { name: '', onTabs: false };
  const root = navigationRef.getRootState();
  return {
    name: navigationRef.getCurrentRoute()?.name ?? '',
    onTabs: root?.routes[root.index]?.name === TABS_ROUTE,
  };
}
