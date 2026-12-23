import { Route } from 'react-router';
import type { createAuthed } from '@duncit/shell';
import PartnersPage from './pages/partners/PartnersPage';
import EngagementSettingsPage from './pages/settings/EngagementSettingsPage';

/** The console's screens, beside the dashboard and profile every console has. */
export function engagementRoutes(authed: ReturnType<typeof createAuthed>) {
  return (
    <>
      <Route path="/partners" element={authed(<PartnersPage />)} />
      <Route path="/settings" element={authed(<EngagementSettingsPage />)} />
    </>
  );
}
