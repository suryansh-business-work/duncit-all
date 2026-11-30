import { Navigate, Route, Routes } from 'react-router';
import { createAuthed, PortalAppShell, ProfilePage } from '@duncit/shell';
import { appConfig } from './config/app-config';
import DashboardPage from './pages/dashboard/DashboardPage';
import FilesPage from './pages/files/FilesPage';
import UploadPage from './pages/upload/UploadPage';
import MediaOrganizerPage from './pages/media-organizer';
import PortalsUploadSettingPage from './pages/upload-settings/PortalsUploadSettingPage';
import MobileUploadSettingPage from './pages/upload-settings/MobileUploadSettingPage';
import MwebUploadSettingPage from './pages/upload-settings/MwebUploadSettingPage';
import { runtime } from './runtime';

const { LoginPage, session } = runtime;
const authed = createAuthed({
  getToken: session.getToken,
  wrap: (el) => (
    <PortalAppShell config={appConfig} nav={appConfig.nav} clearToken={session.clearToken} hasAppAccess={session.hasAppAccess} profileTo="/profile">
      {el}
    </PortalAppShell>
  ),
});

/**
 * The Uploads console's screens. Every one sits behind the login gate and its
 * own page error boundary (createAuthed), so one failing page never takes the
 * console down. Upload Settings and the Media Organizer moved here from the
 * Admin and Tech consoles; their old addresses there point here.
 */
export default function App() {
  return (
    <Routes>
      <Route path="/login" element={<LoginPage />} />
      <Route path="/" element={authed(<DashboardPage />)} />
      <Route path="/profile" element={authed(<ProfilePage />)} />
      <Route path="/files" element={authed(<FilesPage />)} />
      <Route path="/upload" element={authed(<UploadPage />)} />
      <Route path="/organizer" element={authed(<MediaOrganizerPage />)} />
      <Route path="/settings" element={<Navigate to="/settings/portals" replace />} />
      <Route path="/settings/portals" element={authed(<PortalsUploadSettingPage />)} />
      <Route path="/settings/mobile" element={authed(<MobileUploadSettingPage />)} />
      <Route path="/settings/mweb" element={authed(<MwebUploadSettingPage />)} />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
