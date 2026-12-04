import type { ReactElement } from 'react';
import { Route } from 'react-router';
import HostPodsPage from '../host-pods-page/HostPodsPage';
import HostApplyPage from './HostApplyPage';
import HostCategoriesPage from './HostCategoriesPage';
import HostSharePage from './HostSharePage';

/**
 * Host Options pages that each sit on their own route: Requested Pods and
 * Draft Pods (the pages Your Pods split into), Host Share, Your Categories and
 * the application to host another category it links to. `authed` is the
 * console's page wrapper (AppShell + SectionGate + an error boundary per page),
 * so each sits under the HOST section.
 */
export function hostOptionRoutes(authed: (page: ReactElement) => ReactElement) {
  return (
    <>
      <Route path="/host/requested-pods" element={authed(<HostPodsPage page="requested" />)} />
      <Route path="/host/draft-pods" element={authed(<HostPodsPage page="drafts" />)} />
      <Route path="/host/share" element={authed(<HostSharePage />)} />
      <Route path="/host/categories" element={authed(<HostCategoriesPage />)} />
      <Route path="/host/apply" element={authed(<HostApplyPage />)} />
    </>
  );
}
