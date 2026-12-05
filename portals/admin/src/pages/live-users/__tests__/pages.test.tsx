import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, waitFor } from '@testing-library/react';
import { Route } from 'react-router';
import { GraphQLError } from 'graphql';
import type { MockedResponse } from '@apollo/client/testing';
import { renderWithProviders } from '../../../__tests__/testkit';
import { LIVE_DASHBOARD_LINK_INFO, LIVE_DASHBOARD_LINKS, SHARED_LIVE_USERS_DASHBOARD, UNLOCK_LIVE_DASHBOARD } from '../documents';
import { LiveUsersPage, LiveUsersTvPage, SharedLivePage } from '..';
import type { LiveReading } from '../useLiveDashboard';
import { savePass } from '../shared/linkPass';
import { dashboardFixture, linkFixture } from './fixtures';

/** The board itself is tested on its own; here it is a probe of what each page hands it. */
vi.mock('../LiveBoard', () => ({
  default: ({ reading, tv, actions, filter }: { reading: LiveReading; tv?: boolean; actions?: React.ReactNode; filter: { range: string; platform: string | null } }) => (
    <div data-testid="board-probe" data-tv={String(Boolean(tv))} data-range={filter.range} data-platform={filter.platform ?? ''} data-synced={reading.syncedAt ?? ''}>
      {actions}
    </div>
  ),
}));
const live = vi.hoisted(() => ({ reading: null as unknown as LiveReading, filters: [] as unknown[] }));
vi.mock('../useLiveDashboard', async (importOriginal) => ({
  ...(await importOriginal<Record<string, unknown>>()),
  useLiveDashboard: (filter: unknown) => {
    live.filters.push(filter);
    return live.reading;
  },
}));
const screenApi = vi.hoisted(() => ({ toggle: vi.fn(() => Promise.resolve()), on: false, wake: vi.fn() }));
vi.mock('@duncit/shell', async (importOriginal) => ({
  ...(await importOriginal<Record<string, unknown>>()),
  useFullscreen: () => ({ on: screenApi.on, supported: true, toggle: screenApi.toggle }),
  useWakeLock: screenApi.wake,
}));
const clipboard = vi.hoisted(() => ({ copy: vi.fn(() => Promise.resolve(true)) }));
vi.mock('@duncit/utils', async (importOriginal) => ({ ...(await importOriginal<Record<string, unknown>>()), copyToClipboard: clipboard.copy }));
vi.mock('@duncit/user-context', async (importOriginal) => ({
  ...(await importOriginal<Record<string, unknown>>()),
  useUserData: () => ({ user: { user_id: 'u-1', roles: ['SUPER_ADMIN'] }, loading: false }),
}));

beforeEach(() => {
  live.reading = { dashboard: dashboardFixture(), loading: false, error: null, status: 'LIVE', syncedAt: '2026-12-05T08:00:00.000Z', refresh: vi.fn() };
  live.filters = [];
  screenApi.on = false;
  screenApi.toggle.mockClear();
  clipboard.copy.mockClear();
});
afterEach(() => {
  localStorage.clear();
  vi.unstubAllGlobals();
});

/** A large screen: every `min-width` breakpoint query matches. */
const stubWideViewport = () => {
  vi.stubGlobal('matchMedia', (query: string) => ({
    matches: query.includes('min-width'),
    media: query,
    onchange: null,
    addListener: () => undefined,
    removeListener: () => undefined,
    addEventListener: () => undefined,
    removeEventListener: () => undefined,
    dispatchEvent: () => false,
  }));
};

describe('LiveUsersPage', () => {
  it('reads the address’s filters and copies, opens and full-screens the TV screen for them', async () => {
    renderWithProviders(<LiveUsersPage />, { initialEntries: ['/users/realtime?range=ALL_TIME&platform=IOS'], routes: <Route path="/users/realtime" element={<LiveUsersPage />} /> });
    expect(screen.getByTestId('board-probe')).toHaveAttribute('data-range', 'ALL_TIME');
    expect(screen.getByText('Real-Time Dashboard')).toBeInTheDocument();
    fireEvent.click(screen.getByTestId('live-action-copy'));
    await waitFor(() => expect(clipboard.copy).toHaveBeenCalledWith(`${location.origin}/tv/users?range=ALL_TIME&platform=IOS`));
    fireEvent.click(screen.getByTestId('live-action-new-tab'));
    expect(window.open).toHaveBeenCalledWith(`${location.origin}/tv/users?range=ALL_TIME&platform=IOS`, '_blank', 'noopener');
    fireEvent.click(screen.getByTestId('live-action-fullscreen'));
    expect(screenApi.toggle).toHaveBeenCalledTimes(1);
    expect(screen.getByTestId('live-action-tv')).toHaveAttribute('href', '/tv/users?range=ALL_TIME&platform=IOS');
  });

  it('opens the share dialog from the link icon', async () => {
    renderWithProviders(<LiveUsersPage />, { mocks: [{ request: { query: LIVE_DASHBOARD_LINKS }, result: { data: { liveDashboardLinks: [] } } }] });
    fireEvent.click(screen.getByTestId('live-action-share'));
    expect(await screen.findByTestId('live-share-dialog')).toBeInTheDocument();
  });
});

describe('LiveUsersTvPage', () => {
  it('shows the TV board, keeps the screen awake, and goes back to the console with the same filters', () => {
    screenApi.on = true;
    renderWithProviders(<LiveUsersTvPage />, { initialEntries: ['/tv/users?platform=MWEB'], routes: <Route path="/tv/users" element={<LiveUsersTvPage />} /> });
    expect(screen.getByTestId('board-probe')).toHaveAttribute('data-tv', 'true');
    expect(screenApi.wake).toHaveBeenCalled();
    expect(screen.getByTestId('live-action-back')).toHaveAttribute('href', '/users/realtime?platform=MWEB');
    expect(screen.queryByTestId('live-action-new-tab')).toBeNull();
    expect(screen.getByTestId('live-action-fullscreen')).toHaveAccessibleName('Exit full screen');
  });
});

const info = (over: Record<string, unknown> = {}): MockedResponse => ({
  request: { query: LIVE_DASHBOARD_LINK_INFO, variables: { token: 'tok-1' } },
  result: {
    data: {
      liveDashboardLinkInfo: {
        __typename: 'LiveDashboardLinkInfo',
        access: 'PUBLIC',
        label: 'Office TV',
        state: 'ACTIVE',
        expires_at: '2027-01-04T08:00:00.000Z',
        filter: { ...linkFixture().filter, range: 'LAST_30_DAYS', platform: 'ANDROID' },
        ...over,
      },
    },
  },
});
const filterOf = (range = 'LAST_30_DAYS', platform: string | null = 'ANDROID') => ({ range, country: null, state: null, location_id: null, platform });
const shared = (pass: string | null, result: MockedResponse['result']): MockedResponse => ({
  request: { query: SHARED_LIVE_USERS_DASHBOARD, variables: { token: 'tok-1', pass, filter: filterOf() } },
  result,
});
const openLink = (mocks: MockedResponse[]) => renderWithProviders(<SharedLivePage />, { mocks, initialEntries: ['/live/tok-1'], routes: <Route path="/live/:token" element={<SharedLivePage />} /> });

describe('SharedLivePage', () => {
  it('opens a public link straight on the board, on the link’s own filters', async () => {
    openLink([info(), shared(null, { data: { sharedLiveUsersDashboard: dashboardFixture() } })]);
    const board = await screen.findByTestId('board-probe');
    expect(board).toHaveAttribute('data-range', 'LAST_30_DAYS');
    expect(board).toHaveAttribute('data-platform', 'ANDROID');
    expect(await screen.findByText('Shared view · Office TV')).toBeInTheDocument();
  });

  it('fills a large screen with the TV layout and never scrolls it; a phone gets the scrolling layout', async () => {
    stubWideViewport();
    const { unmount } = openLink([info(), shared(null, { data: { sharedLiveUsersDashboard: dashboardFixture() } })]);
    expect(await screen.findByTestId('board-probe')).toHaveAttribute('data-tv', 'true');
    expect(screen.getByTestId('live-shared-board')).toHaveStyle({ overflow: 'hidden' });
    unmount();
    vi.unstubAllGlobals();
    openLink([info(), shared(null, { data: { sharedLiveUsersDashboard: dashboardFixture() } })]);
    expect(await screen.findByTestId('board-probe')).toHaveAttribute('data-tv', 'false');
    expect(screen.getByTestId('live-shared-board')).toHaveStyle({ overflow: 'visible' });
  });

  it('says a link has expired or was turned off, or does not exist', async () => {
    const { unmount } = openLink([info({ state: 'EXPIRED' })]);
    expect(await screen.findByText(/This link has expired/)).toBeInTheDocument();
    unmount();
    const revoked = openLink([info({ state: 'REVOKED' })]);
    expect(await screen.findByText(/This link was turned off/)).toBeInTheDocument();
    revoked.unmount();
    openLink([{ request: { query: LIVE_DASHBOARD_LINK_INFO, variables: { token: 'tok-1' } }, result: { errors: [new GraphQLError('This link does not exist.', { extensions: { code: 'NOT_FOUND' } })] } }]);
    expect(await screen.findByTestId('live-shared-not-found')).toBeInTheDocument();
  });

  it('asks for the password, keeps the pass, and opens the board', async () => {
    openLink([
      info({ access: 'PASSWORD' }),
      { request: { query: UNLOCK_LIVE_DASHBOARD, variables: { token: 'tok-1', password: 'office-tv-1' } }, result: { data: { unlockLiveDashboard: { __typename: 'LiveDashboardPass', pass: 'pass-1', expires_at: '2099-01-01T00:00:00.000Z' } } } },
      shared('pass-1', { data: { sharedLiveUsersDashboard: dashboardFixture() } }),
    ]);
    fireEvent.change(await screen.findByTestId('live-unlock-password'), { target: { value: 'office-tv-1' } });
    fireEvent.click(screen.getByTestId('live-unlock-submit'));
    expect(await screen.findByTestId('board-probe')).toBeInTheDocument();
    expect(localStorage.getItem('live_dashboard_pass:tok-1')).toContain('pass-1');
  });

  it('says a password is wrong, or that there were too many tries', async () => {
    const unlock = (code: string): MockedResponse => ({
      request: { query: UNLOCK_LIVE_DASHBOARD, variables: { token: 'tok-1', password: 'guess-guess' } },
      result: { errors: [new GraphQLError('no', { extensions: { code } })] },
    });
    openLink([info({ access: 'PASSWORD' }), unlock('WRONG_PASSWORD'), unlock('TOO_MANY_ATTEMPTS')]);
    fireEvent.change(await screen.findByTestId('live-unlock-password'), { target: { value: 'guess-guess' } });
    fireEvent.click(screen.getByTestId('live-unlock-submit'));
    expect(await screen.findByText('That password is not right.')).toBeInTheDocument();
    fireEvent.click(screen.getByTestId('live-unlock-submit'));
    expect(await screen.findByText(/Too many tries/)).toBeInTheDocument();
  });

  it('asks again when a kept pass no longer opens the link', async () => {
    savePass('tok-1', 'old-pass', '2099-01-01T00:00:00.000Z');
    openLink([info({ access: 'PASSWORD' }), shared('old-pass', { errors: [new GraphQLError('needs password', { extensions: { code: 'PASSWORD_REQUIRED' } })] })]);
    expect(await screen.findByTestId('live-unlock-form')).toBeInTheDocument();
    expect(localStorage.getItem('live_dashboard_pass:tok-1')).toBeNull();
  });

  it('sends a signed-in link to sign in, and tells a signed-in reader without the role', async () => {
    const { unmount } = openLink([info({ access: 'SIGNED_IN' })]);
    expect(await screen.findByTestId('live-shared-sign-in-button')).toHaveAttribute('href', '/login?redirect=%2Flive%2Ftok-1');
    unmount();
    localStorage.setItem('admin_token', 'staff-token');
    openLink([info({ access: 'SIGNED_IN' }), shared(null, { errors: [new GraphQLError('role', { extensions: { code: 'FORBIDDEN' } })] })]);
    expect(await screen.findByText('Your account cannot open this dashboard.')).toBeInTheDocument();
  });
});
