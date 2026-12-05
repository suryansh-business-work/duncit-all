import type { ReactNode } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { MemoryRouter } from 'react-router';
import App from '../../src/App';
import { byTestId, mount, queryTestId } from '../dom';

const session = vi.hoisted(() => ({ token: null as string | null }));

// The runtime is the shell's own (see runtime.test); here it only has to say
// whether someone is signed in and wrap the page in something recognisable.
vi.mock('../../src/runtime', () => ({
  graphqlUrl: 'http://localhost:2001/graphql',
  runtime: {
    session: { getToken: () => session.token },
    AppShell: ({ children }: Readonly<{ children: ReactNode }>) => <div data-testid="app-shell">{children}</div>,
    LoginPage: () => <div data-testid="login-page" />,
  },
}));
vi.mock('../../src/pages/entity-analytics/EntityAnalyticsPage', () => ({
  default: ({ page }: Readonly<{ page: { path: string; entity: string } }>) => (
    <div data-testid="analytics-page">{page.entity}</div>
  ),
}));
vi.mock('../../src/pages/google-analytics/insights/GoogleAnalyticsInsightsPage', () => ({
  default: () => <div data-testid="google-analytics-insights" />,
}));
vi.mock('../../src/pages/app-downloads/AppDownloadsPage', () => ({
  default: () => <div data-testid="app-downloads-page" />,
}));
vi.mock('../../src/pages/google-analytics/GoogleAnalyticsTagsPage', () => ({
  default: () => <div data-testid="google-analytics-tags" />,
}));
// Each Clickstream page is its own route; the stand-in names the route it was opened on.
vi.mock('../../src/pages/clickstream/routes', async () => {
  const { CLICKSTREAM_PATHS } = await import('../../src/pages/clickstream/copy');
  return {
    CLICKSTREAM_ROUTES: Object.values(CLICKSTREAM_PATHS).map((path) => ({ path, element: <div data-testid="clickstream-page">{path}</div> })),
  };
});
vi.mock('@duncit/shell', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@duncit/shell')>()),
  ProfilePage: () => <div data-testid="profile-page" />,
}));

afterEach(() => {
  session.token = null;
});

const open = (path: string) =>
  mount(
    <MemoryRouter initialEntries={[path]}>
      <App />
    </MemoryRouter>,
  );

describe('Analytics routes', () => {
  it('serves the login page', async () => {
    await open('/login');
    expect(queryTestId('login-page')).not.toBeNull();
  });

  it('sends a signed-out reader to the login page', async () => {
    await open('/pods');
    expect(queryTestId('login-page')).not.toBeNull();
    expect(queryTestId('app-shell')).toBeNull();
  });

  it.each([
    ['/users', 'USERS'],
    ['/pods', 'PODS'],
    ['/clubs', 'CLUBS'],
    ['/club-admins', 'CLUB_ADMINS'],
    ['/hosts', 'HOSTS'],
    ['/growth/contacts', 'CONTACTS'],
    ['/growth/communications', 'COMMUNICATIONS'],
  ])('opens the %s dashboard inside the chrome', async (path, entity) => {
    session.token = 'fixture-session';
    await open(path);
    expect(byTestId('app-shell').contains(byTestId('analytics-page'))).toBe(true);
    expect(byTestId('analytics-page').textContent).toBe(entity);
  });

  it.each([
    ['/google-analytics', 'google-analytics-insights'],
    ['/google-analytics?site=ADS', 'google-analytics-insights'],
    ['/google-analytics/tags', 'google-analytics-tags'],
  ])('opens %s inside the chrome', async (path, testId) => {
    session.token = 'fixture-session';
    await open(path);
    expect(byTestId('app-shell').contains(byTestId(testId))).toBe(true);
  });

  it.each([
    '/clickstream/overview',
    '/clickstream/activity',
    '/clickstream/heatmaps',
    '/clickstream/sessions',
    '/clickstream/intelligence',
    '/clickstream/data',
    '/clickstream/configuration',
    '/clickstream/scheduler',
  ])('opens the Clickstream page %s inside the chrome', async (path) => {
    session.token = 'fixture-session';
    await open(path);
    expect(byTestId('app-shell').contains(byTestId('clickstream-page'))).toBe(true);
    expect(byTestId('clickstream-page').textContent).toBe(path);
  });

  it('opens App Downloads on its own page, not the plain dashboard its spec also lists', async () => {
    session.token = 'fixture-session';
    await open('/app-downloads');
    expect(byTestId('app-shell').contains(byTestId('app-downloads-page'))).toBe(true);
    expect(queryTestId('analytics-page')).toBeNull();
  });

  it('keeps App Downloads behind the sign-in', async () => {
    await open('/app-downloads');
    expect(queryTestId('login-page')).not.toBeNull();
    expect(queryTestId('app-downloads-page')).toBeNull();
  });

  it('keeps Clickstream behind the sign-in', async () => {
    await open('/clickstream/data');
    expect(queryTestId('login-page')).not.toBeNull();
    expect(queryTestId('clickstream-page')).toBeNull();
  });

  it('keeps Google Analytics behind the sign-in', async () => {
    await open('/google-analytics/tags');
    expect(queryTestId('login-page')).not.toBeNull();
    expect(queryTestId('google-analytics-tags')).toBeNull();
  });

  it('serves the profile page behind the same gate', async () => {
    session.token = 'fixture-session';
    await open('/profile');
    expect(queryTestId('profile-page')).not.toBeNull();
  });

  it.each(['/', '/reports/old'])('lands %s on the first dashboard', async (path) => {
    session.token = 'fixture-session';
    await open(path);
    expect(byTestId('analytics-page').textContent).toBe('USERS');
  });
});
