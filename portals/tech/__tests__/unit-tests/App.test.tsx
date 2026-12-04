import { beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, screen } from '@testing-library/react';
import { renderWithProviders } from '../testkit';

const m = vi.hoisted(() => ({ token: 'tok' as string | null }));

// Spread the real shell so the testkit's ColorModeProvider stays intact; only
// the auth wrapper + shared ProfilePage are stubbed.
vi.mock('@duncit/shell', async (io) => {
  const actual = await io<typeof import('@duncit/shell')>();
  return {
    ...actual,
    createAuthed:
      (opts: { getToken: () => string | null; wrap: (el: React.ReactNode) => React.ReactNode }) =>
      (el: React.ReactNode) =>
        opts.getToken() ? opts.wrap(el) : <div>need-login</div>,
    ProfilePage: () => <div>profile-page</div>,
  };
});
vi.mock('@duncit/dialogs', async (io) => ({
  ...(await io<typeof import('@duncit/dialogs')>()),
  NotifyHost: () => <div data-testid="notify-host" />,
}));
vi.mock('../../src/components/AppShell', () => ({
  default: (p: { children: React.ReactNode }) => <div data-testid="shell">{p.children}</div>,
}));
vi.mock('../../src/lib/session', () => ({ getToken: () => m.token }));
vi.mock('../../src/pages/LoginPage', () => ({ default: () => <div>login-page</div> }));
vi.mock('../../src/pages/environment', () => ({ default: () => <div>environment-page</div> }));
vi.mock('../../src/pages/portal-modes', () => ({ default: () => <div>portal-modes-page</div> }));
vi.mock('../../src/pages/feature-flags-page/FeatureFlagsPage', () => ({ default: () => <div>feature-flags-page</div> }));
vi.mock('../../src/pages/AuthenticationPage', () => ({ default: () => <div>authentication-page</div> }));
vi.mock('../../src/pages/server/ServerInfoPage', () => ({ default: () => <div>server-info-page</div> }));
vi.mock('../../src/pages/server/DockerPage', () => ({ default: () => <div>docker-page</div> }));
// Its own routes and permissions are tested in simulator-shell.test.tsx.
vi.mock('../../src/pages/app-web-simulator/routes', async () => {
  const { Route } = await import('react-router');
  return {
    simulatorRoutes: (authed: (el: React.ReactElement) => React.ReactNode) => [
      <Route key="simulator" path="/app-web-simulator/overview" element={authed(<div>simulator-overview</div>)} />,
    ],
  };
});
vi.mock('../../src/pages/security/login-verifications', () => ({ default: () => <div>login-verifications-page</div> }));
vi.mock('../../src/pages/security/verification-requests', () => ({
  default: () => <div>verification-requests-page</div>,
}));
// Each OpenWA page has its own OpenWa*.test.tsx; here only where it is mounted.
vi.mock('../../src/pages/openwa/dashboard', () => ({ default: () => <div>openwa-dashboard</div> }));
vi.mock('../../src/pages/openwa/chats', () => ({ default: () => <div>openwa-chats</div> }));
vi.mock('../../src/pages/openwa/events', () => ({ default: () => <div>openwa-events</div> }));
vi.mock('../../src/pages/openwa/capability-coverage', () => ({ default: () => <div>openwa-coverage</div> }));
vi.mock('../../src/pages/openwa/run', () => ({ default: () => <div>openwa-run</div> }));
vi.mock('../../src/pages/openwa/analytics', () => ({ default: () => <div>openwa-analytics</div> }));
vi.mock('../../src/pages/openwa/audit', () => ({ default: () => <div>openwa-audit</div> }));
vi.mock('../../src/pages/openwa/settings', () => ({ default: () => <div>openwa-settings</div> }));

import App from '../../src/App';

const at = (path: string) => renderWithProviders(<App />, { initialEntries: [path] });

beforeEach(() => {
  m.token = 'tok';
});

describe('App routing', () => {
  it('renders the authed environment page at / inside the shell', () => {
    at('/');
    expect(screen.getByTestId('shell')).toBeInTheDocument();
    expect(screen.getByText('environment-page')).toBeInTheDocument();
    expect(screen.getByTestId('notify-host')).toBeInTheDocument();
  });

  it('renders each named route', () => {
    at('/login');
    expect(screen.getByText('login-page')).toBeInTheDocument();
    at('/portal-modes');
    expect(screen.getByText('portal-modes-page')).toBeInTheDocument();
    at('/feature-flags');
    expect(screen.getByText('feature-flags-page')).toBeInTheDocument();
    at('/authentication');
    expect(screen.getByText('authentication-page')).toBeInTheDocument();
    at('/profile');
    expect(screen.getByText('profile-page')).toBeInTheDocument();
    at('/server/info');
    expect(screen.getByText('server-info-page')).toBeInTheDocument();
    at('/server/docker');
    expect(screen.getByText('docker-page')).toBeInTheDocument();
  });

  it('redirects /server to /server/info and unknown paths to /', () => {
    at('/server');
    expect(screen.getByText('server-info-page')).toBeInTheDocument();
    at('/totally-unknown');
    expect(screen.getByText('environment-page')).toBeInTheDocument();
  });

  it('shows the login fallback when unauthenticated', () => {
    m.token = null;
    at('/');
    expect(screen.getByText('need-login')).toBeInTheDocument();
  });

  it('mounts the two Security verification pages at the paths the sidebar links to, behind the session gate', () => {
    at('/security/login-verifications');
    expect(screen.getByText('login-verifications-page')).toBeInTheDocument();
    at('/security/verification-requests');
    expect(screen.getByText('verification-requests-page')).toBeInTheDocument();

    cleanup();
    m.token = null;
    at('/security/login-verifications');
    expect(screen.queryByText('login-verifications-page')).not.toBeInTheDocument();
    expect(screen.getByText('need-login')).toBeInTheDocument();
  });

  it('mounts the App Web Simulator behind the same session gate', () => {
    at('/app-web-simulator/overview');
    expect(screen.getByTestId('shell')).toContainElement(screen.getByText('simulator-overview'));

    cleanup();
    m.token = null;
    at('/app-web-simulator/overview');
    expect(screen.queryByText('simulator-overview')).not.toBeInTheDocument();
    expect(screen.getByText('need-login')).toBeInTheDocument();
  });

  it('mounts every OpenWA page at the path the sidebar links to, behind the session gate', () => {
    const pages = ['dashboard', 'chats', 'events', 'coverage', 'run', 'analytics', 'audit', 'settings'];
    for (const page of pages) {
      at(page === 'dashboard' ? '/openwa' : `/openwa/${page}`);
      expect(screen.getByTestId('shell')).toContainElement(screen.getByText(`openwa-${page}`));
      cleanup();
    }
    m.token = null;
    at('/openwa/run');
    expect(screen.queryByText('openwa-run')).not.toBeInTheDocument();
    expect(screen.getByText('need-login')).toBeInTheDocument();
  });
});
