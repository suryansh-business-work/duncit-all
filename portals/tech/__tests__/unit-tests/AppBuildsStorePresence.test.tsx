import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createTheme } from '@mui/material/styles';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { renderWithProviders } from '../testkit';
import { ops, resetOps } from '../mocks/ops';
import { appBuild } from '../mocks/app-builds.mock';

vi.mock('@apollo/client/react', async (io) => (await import('../mocks/ops')).apolloOpsFactory(io));
vi.mock('@duncit/dialogs', async (io) => (await import('../mocks/ops')).dialogsOpsFactory(io));
vi.mock('@duncit/table', async (io) => {
  const actual = await io<typeof import('@duncit/table')>();
  const { ops: o } = await import('../mocks/ops');
  return { ...actual, useApolloTableFetch: () => async () => ({ rows: o.tableRows, total: o.tableRows.length }) };
});

import AppBuildsPage from '../../src/pages/app-builds';
import { storeRowStyle, storeStateOf } from '../../src/pages/app-builds/store-presence/storeState';

/** App Builds › Production: the build live on the store in green, the ones with testers in yellow, read from the store. */

const ref = (version: string, build_number: string, track: string, rollout_pct: number | null = null, build_no = '') => ({
  __typename: 'MobileStoreBuild' as const, version, build_number, track, rollout_pct, build_no,
});
const presence = (over: Record<string, unknown> = {}) => ({
  __typename: 'MobileStorePresence' as const,
  app: 'DUNCIT', platform: 'ANDROID', configured: true, error: '', fetched_at: '2026-12-11T08:00:00.000Z',
  live_version: '1.87.1575', store_url: 'https://play.google.com/store/apps/details?id=x',
  live: [ref('1.87.1575', '211631557', 'production', null, 'AND-LIVE')],
  testing: [ref('1.87.1591', '211631573', 'internal')],
  ...over,
});
const refetch = vi.fn(() => Promise.resolve({}));
const seed = (value: unknown) => {
  ops.q.MobileStorePresence = { data: { mobileStorePresence: value }, refetch };
};
const rowOf = async (name: string) => (await screen.findByText(name)).closest('[role="row"]') as HTMLElement;

beforeEach(() => {
  resetOps();
  refetch.mockClear();
  ops.tableRows = [
    appBuild({ id: 'live', build_no: 'AND-LIVE', build_number: '1', version: '1.87.1575', build_name: 'live.aab' }),
    appBuild({ id: 'test', build_no: 'AND-TEST', build_number: '211631573', version: '1.87.1591', build_name: 'testers.aab' }),
    appBuild({ id: 'stage', build_no: 'AND-STAGE', build_number: '211631573', version: '1.87.1591', app_env: 'STAGING', build_name: 'staging.apk' }),
    appBuild({ id: 'old', build_no: 'AND-OLD', build_number: '9', version: '1.80.0', build_name: 'old.aab' }),
  ];
});

describe('the store above the builds', () => {
  it('names what is live and what testers have, and colours those rows', async () => {
    seed(presence());
    renderWithProviders(<AppBuildsPage platform="ANDROID" />);
    const bar = await screen.findByTestId('store-presence');
    expect(within(bar).getByText('Live on Google Play: 1.87.1575')).toBeInTheDocument();
    expect(within(bar).getByText('With testers: 1.87.1591 (internal)')).toBeInTheDocument();
    expect(bar).toHaveTextContent('Green rows are live on Google Play; yellow rows are with testers');

    const live = await rowOf('live.aab');
    expect(within(live).getByTestId('store-state-LIVE')).toHaveTextContent('Live');
    expect(live.getAttribute('style')).toContain('inset 4px 0 0');
    expect(within(await rowOf('testers.aab')).getByTestId('store-state-TESTING')).toHaveTextContent('Testers');
    // A staging build sharing the build number never lights up, and neither does an old one.
    const staging = await rowOf('staging.apk');
    expect(within(staging).queryByTestId(/store-state-/)).not.toBeInTheDocument();
    expect(staging.getAttribute('style') ?? '').not.toContain('inset');
    expect(within(await rowOf('old.aab')).queryByTestId(/store-state-/)).not.toBeInTheDocument();
  });

  it('shows a staged rollout with its share, and says when nothing is live yet', async () => {
    seed(presence({ live: [ref('1.88.0', '7', 'production', 20)], testing: [] }));
    const { unmount } = renderWithProviders(<AppBuildsPage platform="ANDROID" />);
    expect(await screen.findByText('Rolling out on Google Play: 1.88.0 to 20%')).toBeInTheDocument();
    unmount();
    seed(presence({ platform: 'IOS', live: [], testing: [], live_version: null }));
    renderWithProviders(<AppBuildsPage platform="IOS" />);
    expect(await screen.findByText('Nothing live on App Store yet')).toBeInTheDocument();
  });

  it('reads the store again on request', async () => {
    seed(presence());
    renderWithProviders(<AppBuildsPage platform="ANDROID" />);
    fireEvent.click(await screen.findByRole('button', { name: 'Read Google Play again' }));
    await waitFor(() => expect(refetch).toHaveBeenCalledWith({ app: 'DUNCIT', platform: 'ANDROID', refresh: true }));
  });

  it('says when the store could not be read, with the way to try again', async () => {
    seed(presence({ live: [], testing: [], error: 'The service account has no access' }));
    renderWithProviders(<AppBuildsPage platform="ANDROID" app="VENUE" />);
    const alert = await screen.findByTestId('store-presence-error');
    expect(alert).toHaveTextContent('Could not read Google Play: The service account has no access');
    fireEvent.click(within(alert).getByRole('button', { name: 'Read Google Play again' }));
    expect(refetch).toHaveBeenCalledWith({ app: 'VENUE', platform: 'ANDROID', refresh: true });
  });

  it('shows nothing while the store is not connected or not yet read', async () => {
    seed(presence({ configured: false }));
    renderWithProviders(<AppBuildsPage platform="ANDROID" />);
    expect(await screen.findByText('live.aab')).toBeInTheDocument();
    expect(screen.queryByTestId('store-presence')).not.toBeInTheDocument();
    expect(screen.queryByTestId('store-presence-error')).not.toBeInTheDocument();
  });
});

describe('storeStateOf and storeRowStyle', () => {
  const row = (over: Record<string, string> = {}) => ({ build_no: 'B1', build_number: '45', app_env: 'PRODUCTION', ...over });
  const lists = { live: [ref('1.0.0', '45', 'production')], testing: [ref('1.1.0', '', 'testflight', null, 'B2')] };

  it('matches a build by its build number, or by our build id when the store entry carries one', () => {
    expect(storeStateOf(row(), lists)).toBe('LIVE');
    expect(storeStateOf(row({ build_no: 'B2', build_number: '' }), lists)).toBe('TESTING');
    expect(storeStateOf(row({ build_no: 'B3', build_number: '' }), lists)).toBeNull();
    expect(storeStateOf(row(), null)).toBeNull();
    expect(storeStateOf(row({ app_env: 'STAGING' }), lists)).toBeNull();
  });

  it('colours live green and testers yellow, each with a bar on the left edge', () => {
    const theme = createTheme();
    const style = storeRowStyle(theme, lists);
    expect(style(row())?.boxShadow).toBe(`inset 4px 0 0 ${theme.palette.success.main}`);
    expect(style(row({ build_no: 'B2', build_number: '' }))?.boxShadow).toBe(`inset 4px 0 0 ${theme.palette.warning.main}`);
    expect(style(row({ build_number: '1' }))).toBeUndefined();
  });
});
