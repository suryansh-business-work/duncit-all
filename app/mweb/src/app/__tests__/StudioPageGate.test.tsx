import type { JSX } from 'react';
import { render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { StudioPageGate, withStudioPage } from '../AppRoutes/StudioPageGate';

const h = vi.hoisted(() => ({
  flags: {} as Record<string, boolean>,
  user: { me: undefined as { roles: string[] } | undefined, loading: false },
}));

vi.mock('../../hooks/useFeatureFlag', () => ({
  useFeatureFlag: (key: string, defaultValue = false) => h.flags[key] ?? defaultValue,
}));
vi.mock('../../user-info/useUserInfo', () => ({ useUserInfo: () => h.user }));
vi.mock('../RouteFallback', () => ({ default: () => <div data-testid="route-fallback" /> }));
// The sign-in and products guards have suites of their own; here only which one wraps the page.
vi.mock('../AppRoutes/routeGuards', () => ({
  withAuth: (el: JSX.Element) => <div data-testid="with-auth">{el}</div>,
  withProducts: (el: JSX.Element) => <div data-testid="with-products">{el}</div>,
}));

function Where() {
  return <div data-testid="where">{useLocation().pathname}</div>;
}

const mount = (mode: 'HOST' | 'VENUE' | 'ECOMM', flag = 'app_studio_x') =>
  render(
    <MemoryRouter initialEntries={['/page']}>
      <Routes>
        <Route
          path="/page"
          element={
            <StudioPageGate mode={mode} flag={flag}>
              <div data-testid="page" />
            </StudioPageGate>
          }
        />
        <Route path="*" element={<Where />} />
      </Routes>
    </MemoryRouter>,
  );

beforeEach(() => {
  h.flags = {};
  h.user = { me: { roles: ['USER', 'VENUE_OWNER'] }, loading: false };
});

describe('StudioPageGate', () => {
  it('shows the page to an account holding the studio role while the flag is on', () => {
    h.flags = { app_studio_x: true };
    mount('VENUE');
    expect(screen.getByTestId('page')).toBeInTheDocument();
  });

  it('keeps the page when the server has no row for the flag', () => {
    mount('VENUE');
    expect(screen.getByTestId('page')).toBeInTheDocument();
  });

  it.each([
    ['HOST', '/host/options'],
    ['VENUE', '/venues/options'],
    ['ECOMM', '/products/options'],
  ] as const)('sends a %s partner to the studio Options page when the flag is off', (mode, options) => {
    h.flags = { app_studio_x: false };
    h.user = { me: { roles: ['HOST', 'VENUE_OWNER', 'ECOMM_MANAGER'] }, loading: false };
    mount(mode);
    expect(screen.queryByTestId('page')).toBeNull();
    expect(screen.getByTestId('where')).toHaveTextContent(options);
  });

  it('waits for the account before deciding on the role', () => {
    h.user = { me: undefined, loading: true };
    mount('VENUE');
    expect(screen.getByTestId('route-fallback')).toBeInTheDocument();
    expect(screen.queryByTestId('page')).toBeNull();
  });

  it('sends an account without the studio role Home', () => {
    mount('HOST');
    expect(screen.queryByTestId('page')).toBeNull();
    expect(screen.getByTestId('where')).toHaveTextContent(/^\/$/);
  });

  it('sends a signed-out read (no account) Home', () => {
    h.user = { me: undefined, loading: false };
    mount('VENUE');
    expect(screen.getByTestId('where')).toHaveTextContent(/^\/$/);
  });
});

describe('withStudioPage', () => {
  const renderRoute = (el: JSX.Element) => render(<MemoryRouter>{el}</MemoryRouter>);

  it('puts a Host or Venue page behind sign-in only', () => {
    renderRoute(withStudioPage('VENUE', 'app_studio_x', <div data-testid="page" />));
    expect(screen.getByTestId('with-auth')).toContainElement(screen.getByTestId('page'));
    expect(screen.queryByTestId('with-products')).toBeNull();
  });

  it('puts a Brand page behind the products guard as well', () => {
    h.user = { me: { roles: ['ECOMM_MANAGER'] }, loading: false };
    renderRoute(withStudioPage('ECOMM', 'app_studio_x', <div data-testid="page" />));
    expect(screen.getByTestId('with-products')).toContainElement(screen.getByTestId('page'));
    expect(screen.queryByTestId('with-auth')).toBeNull();
  });
});
