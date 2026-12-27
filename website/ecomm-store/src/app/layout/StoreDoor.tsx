import { useLocation } from 'react-router';

import { StoreClosedPage } from '../../pages/closed/StoreClosedPage';
import { useStoreSettings } from '../providers/StoreSettingsProvider';
import { isOpenWhileClosed } from '../route-paths';
import { AppShell } from './AppShell';

/** The store, or its "opening soon" page while it is switched off. Pages past customers need stay open. */
export function StoreDoor() {
  const { store_enabled: open } = useStoreSettings();
  const { pathname } = useLocation();
  return open || isOpenWhileClosed(pathname) ? <AppShell /> : <StoreClosedPage />;
}
