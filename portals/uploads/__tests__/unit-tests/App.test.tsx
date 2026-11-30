import type { ReactNode } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter, useLocation } from 'react-router';

const m = vi.hoisted(() => ({ token: null as string | null }));

/** The login page, showing where it would send the person back to. */
function LoginProbe() {
  const location = useLocation();
  return <div data-testid="login">{new URLSearchParams(location.search).get('redirect')}</div>;
}

vi.mock('../../src/runtime', () => ({
  graphqlUrl: 'http://localhost:2001/graphql',
  runtime: {
    LoginPage: LoginProbe,
    session: { getToken: () => m.token, clearToken: vi.fn(), hasAppAccess: () => true },
  },
}));
vi.mock('@duncit/shell', async (io) => ({
  ...(await io<typeof import('@duncit/shell')>()),
  PortalAppShell: ({ children }: { children: ReactNode }) => <div data-testid="chrome">{children}</div>,
  ProfilePage: () => <div data-testid="page">profile</div>,
}));
/** A screen stand-in that names itself. A declaration, so the hoisted mocks can call it. */
function page(name: string) {
  return { default: () => <div data-testid="page">{name}</div> };
}
vi.mock('../../src/pages/dashboard/DashboardPage', () => page('dashboard'));
vi.mock('../../src/pages/files/FilesPage', () => page('files'));
vi.mock('../../src/pages/upload/UploadPage', () => page('upload'));
vi.mock('../../src/pages/media-organizer', () => page('organizer'));
vi.mock('../../src/pages/upload-settings/PortalsUploadSettingPage', () => page('settings-portals'));
vi.mock('../../src/pages/upload-settings/MobileUploadSettingPage', () => page('settings-mobile'));
vi.mock('../../src/pages/upload-settings/MwebUploadSettingPage', () => page('settings-mweb'));

import App from '../../src/App';

function Where() {
  return <output data-testid="where">{useLocation().pathname}</output>;
}

const renderAt = (path: string) =>
  render(
    <MemoryRouter initialEntries={[path]}>
      <App />
      <Where />
    </MemoryRouter>,
  );

beforeEach(() => {
  m.token = 'tok-1';
});

describe('App routes', () => {
  it.each([
    ['/', 'dashboard'],
    ['/files', 'files'],
    ['/upload', 'upload'],
    ['/organizer', 'organizer'],
    ['/settings/portals', 'settings-portals'],
    ['/settings/mobile', 'settings-mobile'],
    ['/settings/mweb', 'settings-mweb'],
    ['/profile', 'profile'],
  ])('opens %s inside the console chrome', (path, name) => {
    renderAt(path);
    expect(screen.getByTestId('chrome')).toHaveTextContent(name);
  });

  it('opens Upload Settings on the Portals page', () => {
    renderAt('/settings');
    expect(screen.getByTestId('where')).toHaveTextContent('/settings/portals');
    expect(screen.getByTestId('page')).toHaveTextContent('settings-portals');
  });

  it('sends an unknown address to the dashboard', () => {
    renderAt('/nowhere');
    expect(screen.getByTestId('where')).toHaveTextContent(/^\/$/);
  });

  it('sends anyone signed out to the login page, remembering where they were going', () => {
    m.token = null;
    renderAt('/files');
    expect(screen.getByTestId('login')).toHaveTextContent('/files');
    expect(screen.queryByTestId('page')).not.toBeInTheDocument();
  });
});
