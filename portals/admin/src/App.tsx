import { Routes, Route, Navigate } from 'react-router';
import { PageErrorBoundary, ProfilePage, RequireAuth } from '@duncit/shell';
import AppShell from './components/AppShell';
import LoginPage from './pages/LoginPage';
import HubPage from './pages/HubPage';
import UsersPage from './pages/UsersPage';
import UserDetailsPage from './pages/UserDetailsPage';
import UsersDashboardPage from './pages/users-dashboard/UsersDashboardPage';
import { LiveUsersPage, LiveUsersTvPage, SharedLivePage } from './pages/live-users';
import DashboardPage from './pages/DashboardPage';
import SettingsPage from './pages/SettingsPage';
import PortalAppSettingsPage from './pages/portal-app-settings';
import RolesPage from './pages/RolesPage';
import CategoriesPage from './pages/CategoriesPage';
import LocationsPage from './pages/LocationsPage';
import LocationSubscriptionsPage from './pages/location-subscriptions';
import PartnersPage from './pages/PartnersPage';
import UploadSettingsMovedPage from './pages/upload-settings/UploadSettingsMovedPage';
import BrandingPage from './pages/BrandingPage';
import LoginPagesPage from './pages/login-pages';
import BadgesPage from './pages/BadgesPage';
import SomethingForYouPage from './pages/something-for-you/SomethingForYouPage';
import { MembershipPlansPage, MembershipSubscribersPage } from './pages/membership';
import ApprovalsPage from './pages/approvals-page';
import PortalAccessPage from './pages/portal-access-page';
import StudioAppsPage from './pages/studio-apps/StudioAppsPage';
import { EmailValidationLogsPage, EmailValidationsDashboardPage } from './pages/email-validations';
import { getToken } from './lib/session';

export default function App() {
  return (
    <Routes>
      <Route path="/login" element={<LoginPage />} />
      {/* A share link stands outside the sign-in; the TV screen is signed in but has no console chrome. */}
      <Route path="/live/:token" element={<SharedLivePage />} />
      <Route
        path="/tv/users"
        element={
          <RequireAuth getToken={getToken}>
            <LiveUsersTvPage />
          </RequireAuth>
        }
      />
      <Route
        path="*"
        element={
          <RequireAuth getToken={getToken}>
            <AppShell>
              <PageErrorBoundary>
                <Routes>
                  <Route path="/hub" element={<HubPage />} />
                  <Route path="/dashboard" element={<DashboardPage />} />
                  <Route path="/users" element={<UsersPage />} />
                  <Route path="/users/:user_id" element={<UserDetailsPage />} />
                  <Route path="/users-dashboard" element={<UsersDashboardPage />} />
                  <Route path="/users/realtime" element={<LiveUsersPage />} />
                  <Route path="/categories" element={<CategoriesPage />} />
                  <Route path="/locations" element={<LocationsPage />} />
                  <Route path="/location-subscriptions" element={<LocationSubscriptionsPage />} />
                  <Route path="/partners" element={<PartnersPage />} />
                  <Route path="/badges" element={<BadgesPage />} />
                  <Route path="/something-for-you" element={<SomethingForYouPage />} />
                  <Route path="/membership/plans" element={<MembershipPlansPage />} />
                  <Route path="/membership/subscribers" element={<MembershipSubscribersPage />} />
                  <Route path="/approvals" element={<ApprovalsPage />} />
                  <Route path="/portal-access" element={<PortalAccessPage />} />
                  <Route path="/studio-apps" element={<StudioAppsPage />} />
                  <Route path="/email-validations/dashboard" element={<EmailValidationsDashboardPage />} />
                  <Route path="/email-validations/logs" element={<EmailValidationLogsPage />} />
                  <Route path="/email-validations" element={<Navigate to="/email-validations/dashboard" replace />} />
                  {/* Upload Settings moved to the Uploads console; the old addresses say so and link there. */}
                  <Route path="/upload-settings/portals" element={<UploadSettingsMovedPage to="/settings/portals" />} />
                  <Route path="/upload-settings/mobile" element={<UploadSettingsMovedPage to="/settings/mobile" />} />
                  <Route path="/upload-settings/mweb" element={<UploadSettingsMovedPage to="/settings/mweb" />} />
                  <Route path="/branding" element={<BrandingPage />} />
                  <Route path="/login-pages/:app" element={<LoginPagesPage />} />
                  <Route path="/login-pages" element={<Navigate to="/login-pages/duncit" replace />} />
                  <Route path="/rbac/roles" element={<RolesPage />} />
                  <Route path="/profile" element={<ProfilePage />} />
                  <Route path="/settings" element={<SettingsPage />} />
                  <Route path="/portal-app-settings" element={<PortalAppSettingsPage />} />
                  <Route path="*" element={<Navigate to="/hub" replace />} />
                </Routes>
              </PageErrorBoundary>
            </AppShell>
          </RequireAuth>
        }
      />
    </Routes>
  );
}
