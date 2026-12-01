import { beforeEach, describe, expect, it, vi } from 'vitest';
import { screen } from '@testing-library/react';
import { Route } from 'react-router';
import { renderWithProviders } from '../testkit';

// The session gate and sign-out live in the shell's PortalAppShell and are
// tested there; this portal's part is handing it its own config and session.
const clearTokenSpy = vi.hoisted(() => vi.fn());
const hasAppAccessSpy = vi.hoisted(() => vi.fn());
const shellProps = vi.hoisted(() => ({ current: null as Record<string, unknown> | null }));

vi.mock('../../src/lib/session', () => ({
  clearToken: clearTokenSpy,
  hasAppAccess: hasAppAccessSpy,
  SUPER_ROLE: 'SUPER_ADMIN',
}));
const account = vi.hoisted(() => ({ user: null as { roles: string[] } | null }));

vi.mock('@duncit/user-context', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@duncit/user-context')>()),
  useUserData: () => account,
}));
vi.mock('@duncit/shell', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@duncit/shell')>()),
  PortalAppShell: (props: Record<string, unknown>) => {
    shellProps.current = props;
    return <div data-testid="portal-shell">{props.children as React.ReactNode}</div>;
  },
}));

import AppShell from '../../src/components/AppShell';
import { appConfig } from '../../src/config/app-config';
import { SIMULATOR_NAV } from '../../src/config/simulator-nav';

beforeEach(() => {
  account.user = { roles: ['TECH_MANAGER'] };
});

describe('AppShell adapter', () => {
  it('renders its children inside the shared console chrome', () => {
    renderWithProviders(
      <AppShell>
        <div>child-content</div>
      </AppShell>,
    );

    expect(screen.getByTestId('portal-shell')).toContainElement(screen.getByText('child-content'));
  });

  it("hands the shell this portal's config, sidebar, session gate and profile route", () => {
    renderWithProviders(<AppShell>x</AppShell>);

    expect(shellProps.current).toMatchObject({
      config: appConfig,
      nav: appConfig.nav,
      clearToken: clearTokenSpy,
      hasAppAccess: hasAppAccessSpy,
      profileTo: '/profile',
    });
  });
});

describe('somebody who is here for the simulator alone', () => {
  const at = (path: string) =>
    renderWithProviders(<div />, {
      initialEntries: [path],
      routes: (
        <>
          <Route path="/app-web-simulator/overview" element={<AppShell>the overview</AppShell>} />
          <Route path="*" element={<AppShell>{`page ${path}`}</AppShell>} />
        </>
      ),
    });

  beforeEach(() => {
    account.user = { roles: ['USER', 'SIMULATOR_USER'] };
  });

  it('gets the simulator as the whole sidebar', () => {
    at('/app-web-simulator/devices');
    expect(shellProps.current?.nav).toEqual([SIMULATOR_NAV]);
    expect(screen.getByText('page /app-web-simulator/devices')).toBeInTheDocument();
  });

  it('keeps their own profile', () => {
    at('/profile');
    expect(screen.getByText('page /profile')).toBeInTheDocument();
  });

  it.each(['/', '/server/terminal', '/security/ssl'])('is taken from %s to the overview, and never sees that page', (path) => {
    at(path);
    expect(screen.getByText('the overview')).toBeInTheDocument();
    expect(screen.queryByText(`page ${path}`)).not.toBeInTheDocument();
  });
});

describe('everybody else', () => {
  it.each([[['TECH_MANAGER']], [['SUPER_ADMIN']], [['SIMULATOR_USER', 'TECH_MANAGER']]])('with %j keeps the whole console', (roles) => {
    account.user = { roles };
    renderWithProviders(<AppShell>the page</AppShell>, { initialEntries: ['/server/terminal'] });
    expect(shellProps.current?.nav).toBe(appConfig.nav);
    expect(screen.getByText('the page')).toBeInTheDocument();
  });

  it('sees no sidebar shrink while their account is still loading', () => {
    account.user = null;
    renderWithProviders(<AppShell>the page</AppShell>, { initialEntries: ['/server/terminal'] });
    expect(shellProps.current?.nav).toBe(appConfig.nav);
    expect(screen.getByText('the page')).toBeInTheDocument();
  });
});
