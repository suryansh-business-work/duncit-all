import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { renderWithProviders } from '../testkit';
import { mutation, ops, resetOps } from '../mocks/ops';
import { appBuild } from '../mocks/app-builds.mock';
import { crmApp, historyEntry, memberApp, preflight, studioApp, testFlightPage, venueApp } from '../mocks/mobile-apps.mock';
import { releasePage, releaseRow } from '../mocks/releases.mock';

vi.mock('@apollo/client/react', async (io) => (await import('../mocks/ops')).apolloOpsFactory(io));
vi.mock('@duncit/dialogs', async (io) => (await import('../mocks/ops')).dialogsOpsFactory(io));

import ReleaseDialog from '../../src/pages/mobile-apps/release/ReleaseDialog';
import type { ReleaseRequest } from '../../src/pages/mobile-apps/release/useReleaseAction';
import PlatformReleases from '../../src/pages/mobile-apps/platform/PlatformReleases';
import PlatformSectionView from '../../src/pages/mobile-apps/platform/PlatformSectionView';
import PlayTesting from '../../src/pages/mobile-apps/platform/PlayTesting';
import RolloutCard from '../../src/pages/mobile-apps/platform/RolloutCard';
import TestFlightPanel from '../../src/pages/mobile-apps/platform/TestFlightPanel';
import { targetKey } from '../../src/pages/mobile-apps/labels';

beforeEach(() => resetOps());

const onClose = vi.fn();
const onReleased = vi.fn();
const open = (request: ReleaseRequest, over: Parameters<typeof preflight>[0] = {}) => {
  ops.q.ReleasePreflight = { data: { releasePreflight: preflight(over) } };
  return renderWithProviders(<ReleaseDialog request={request} onClose={onClose} onReleased={onReleased} />);
};
const build = (target: ReleaseRequest extends infer R ? (R extends { target: infer T } ? T : never) : never): ReleaseRequest => ({ kind: 'build', buildId: 'b1', target });
const confirmButton = () => screen.getByTestId('release-confirm');

describe('the release check', () => {
  beforeEach(() => {
    onClose.mockReset();
    onReleased.mockReset();
  });

  it('shows exactly what would be sent, and each check in words', () => {
    open(build('PLAY_INTERNAL'));
    const facts = screen.getByTestId('preflight-facts');
    expect(facts).toHaveTextContent('test.example.app');
    expect(facts).toHaveTextContent('1.2.0 (45)');
    expect(facts).toHaveTextContent('Production');
    expect(facts).not.toHaveTextContent('Organizations');
    expect(screen.getByTestId('preflight-check-build')).toHaveTextContent('Build · Passed');
    expect(screen.getByTestId('preflight-check-testing')).toHaveTextContent('Testing · Check thisThis build has not been to testers.');
    expect(confirmButton()).toHaveTextContent('Push to internal testing');
  });

  it('sends a testing push at once, and tells the page', async () => {
    open(build('PLAY_CLOSED'), { target: 'PLAY_CLOSED' });
    fireEvent.click(confirmButton());
    await waitFor(() => expect(onReleased).toHaveBeenCalled());
    expect(mutation('PushAppBuildToPlayStore').mock.calls[0][0].variables).toMatchObject({ id: 'b1', track: 'CLOSED', rollout_pct: null });
    expect(onClose).toHaveBeenCalled();
    // The push is only queued at this point, so nothing may be called started or successful.
    expect(ops.notify).toHaveBeenCalledWith(
      'Sending DUN-BLD-1 (v1.2.0). Nothing is released until the store accepts it. Follow each step in Builds.',
      'info',
      8000,
    );
    expect(ops.notifySuccess).not.toHaveBeenCalled();
  });

  it('needs a production release acknowledged, and starts it at the share chosen', async () => {
    open(build('PLAY_PRODUCTION'), { target: 'PLAY_PRODUCTION', production: true, staged_rollout: true });
    expect(confirmButton()).toBeDisabled();
    fireEvent.click(screen.getByRole('checkbox', { name: /Release Duncit 1\.2\.0 to everyone on this store/ }));
    fireEvent.mouseDown(screen.getByRole('combobox', { name: 'Share of users' }));
    fireEvent.click(await screen.findByRole('option', { name: '20%' }));
    fireEvent.click(confirmButton());
    await waitFor(() => expect(mutation('PushAppBuildToPlayStore')).toHaveBeenCalled());
    expect(mutation('PushAppBuildToPlayStore').mock.calls[0][0].variables).toEqual({
      id: 'b1',
      track: 'PRODUCTION',
      rollout_pct: 20,
      confirm: { app: 'DUNCIT', identifier: 'test.example.app', version: '1.2.0', idempotency_key: expect.any(String) },
    });
  });

  it('names the organizations of a private release, in the private release’s own words', async () => {
    open(build('APP_REVIEW'), {
      target: 'APP_REVIEW', store: 'APP_STORE', app: 'CRM', app_name: 'Duncit CRM', distribution: 'APPLE_CUSTOM_APP', organizations: ['Duncit (2168850)'], production: true,
    });
    expect(screen.getByTestId('preflight-facts')).toHaveTextContent('Duncit (2168850)');
    expect(confirmButton()).toHaveTextContent('Submit for custom app review');
    fireEvent.click(screen.getByRole('checkbox', { name: /to the organizations above only/ }));
    fireEvent.click(confirmButton());
    await waitFor(() => expect(mutation('PushAppBuildToAppStore')).toHaveBeenCalled());
    expect(mutation('PushAppBuildToAppStore').mock.calls[0][0].variables).toMatchObject({ id: 'b1', track: 'APP_STORE' });
  });

  it('cannot be confirmed while a check blocks it', () => {
    open(build('TESTFLIGHT'), {
      target: 'TESTFLIGHT', store: 'APP_STORE', distribution: 'APPLE_CUSTOM_APP', app_env: 'STAGING', build_number: '', identifier: '', signing_identity: '', release_notes: '', organizations: [], can_release: false,
      checks: [{ key: 'environment', status: 'BLOCK', detail: 'This build talks to the staging server.' }],
    });
    expect(screen.getByText(/This release is blocked/)).toBeInTheDocument();
    expect(screen.getByTestId('preflight-check-environment')).toHaveTextContent('Backend environment · Blocked');
    expect(within(screen.getByTestId('preflight-facts')).getAllByText('None')).toHaveLength(4);
    expect(screen.getByTestId('preflight-facts')).toHaveTextContent('Staging');
    expect(confirmButton()).toBeDisabled();
  });

  it('reports a refusal and stays open, and cannot be closed while a push is on its way', async () => {
    ops.mut.PushAppBuildToPlayStore = vi.fn().mockRejectedValue(new Error('No organization is set.'));
    const first = open(build('PLAY_INTERNAL'));
    fireEvent.click(confirmButton());
    await waitFor(() => expect(ops.notifyError).toHaveBeenCalledWith('No organization is set.'));
    expect(onClose).not.toHaveBeenCalled();
    first.unmount();
    ops.mutLoading.PushAppBuildToPlayStore = true;
    open(build('PLAY_INTERNAL'));
    expect(screen.getByRole('button', { name: 'Cancel' })).toBeDisabled();
    fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape' });
    expect(onClose).not.toHaveBeenCalled();
  });

  it('waits for the checks, and shows why they could not be read', () => {
    ops.q = {};
    const { unmount } = renderWithProviders(<ReleaseDialog request={build('TESTFLIGHT')} onClose={onClose} onReleased={onReleased} />);
    expect(screen.getByTestId('release-loading')).toBeInTheDocument();
    expect(confirmButton()).toBeDisabled();
    unmount();
    ops.q = { LatestReleasePreflight: { error: new Error('There is no build to submit.') } };
    renderWithProviders(<ReleaseDialog request={{ kind: 'latest', app: 'CRM', store: 'APP_STORE' }} onClose={onClose} onReleased={onReleased} />);
    expect(screen.getByText('There is no build to submit.')).toBeInTheDocument();
  });

  it('marks the dialog by how the store hands the application out, so Venue Studio reads as public', () => {
    const venue = open(build('APP_REVIEW'), { target: 'APP_REVIEW', store: 'APP_STORE', app: 'VENUE', app_name: 'Venue Studio by Duncit', distribution: 'PUBLIC', production: true });
    const title = screen.getByRole('heading', { name: /release/i });
    expect(within(title).getByTestId('PhoneIphoneIcon')).toBeInTheDocument();
    expect(within(title).queryByTestId('VerifiedUserIcon')).not.toBeInTheDocument();
    expect(confirmButton()).toHaveTextContent('Submit for App Store review');
    venue.unmount();
    open(build('APP_REVIEW'), { target: 'APP_REVIEW', store: 'APP_STORE', app: 'CRM', distribution: 'APPLE_CUSTOM_APP', production: true });
    expect(within(screen.getByRole('heading', { name: /release/i })).getByTestId('VerifiedUserIcon')).toBeInTheDocument();
  });

  it('calls each target what it is for that application', () => {
    expect(targetKey('PLAY_PRODUCTION', true)).toBe('techMobile.targetPrivateProduction');
    expect(targetKey('PLAY_CLOSED', true)).toBe('techMobile.targetPlayClosed');
    expect(targetKey('APP_REVIEW', false)).toBe('techMobile.targetAppReview');
  });
});

const builds = (rows = [appBuild({ id: 'b9', version: '2.0.0', build_no: 'DUN-BLD-9', artifacts: [{ kind: 'AAB', name: 'a.aab', url: 'https://x/a.aab', file_id: 'f', size_mb: 1, error: '' }] })]) => {
  ops.q.AppBuildsTable = { data: { appBuildsTable: { rows } } };
  ops.q.CrmAppBuildsTable = { data: { appBuildsTable: { rows } } };
};

describe('Google Play testing', () => {
  const page = (over = {}) => releasePage({ store: 'GOOGLE_PLAY', tracks: ['production', 'internal', 'alpha'], rows: [
    releaseRow({ id: 'p', store: 'GOOGLE_PLAY', version: 'live-1', track: 'production', issue: null }),
    releaseRow({ id: 'i', store: 'GOOGLE_PLAY', version: 'test-1', track: 'internal', status: 'TESTING', issue: null }),
  ], ...over });

  it('sends a chosen build to the tracks the store has, and lists only the testing ones', async () => {
    builds([
      appBuild({ id: 'b9', version: '2.0.0', build_no: 'DUN-BLD-9', artifacts: [{ kind: 'AAB', name: 'a.aab', url: 'https://x/a', file_id: 'f', size_mb: 1, error: '' }] }),
      appBuild({ id: 'b8', version: '1.9.0', build_no: 'DUN-BLD-8', artifacts: [{ kind: 'AAB', name: 'a.aab', url: 'https://x/a', file_id: 'f', size_mb: 1, error: '' }] }),
      appBuild({ id: 'apk', artifacts: [{ kind: 'APK', name: 'a.apk', url: 'https://x/a', file_id: 'f', size_mb: 1, error: '' }] }),
      appBuild({ id: 'bad', status: 'FAILED' }),
    ]);
    ops.q.StoreReleases = { data: { storeReleases: page() } };
    ops.q.ReleasePreflight = { data: { releasePreflight: preflight() } };
    renderWithProviders(<PlayTesting app={memberApp()} />);
    expect(await screen.findByText('test-1')).toBeInTheDocument();
    expect(screen.queryByText('live-1')).not.toBeInTheDocument();
    expect(screen.getByTestId('push-play_closed')).toBeInTheDocument();
    fireEvent.mouseDown(screen.getByRole('combobox', { name: 'Build' }));
    expect(await screen.findAllByRole('option')).toHaveLength(2);
    fireEvent.click(screen.getByRole('option', { name: 'v1.9.0 · DUN-BLD-8' }));
    fireEvent.click(screen.getByTestId('push-play_internal'));
    fireEvent.click(await screen.findByTestId('release-confirm'));
    await waitFor(() => expect(mutation('PushAppBuildToPlayStore')).toHaveBeenCalled());
    expect(mutation('PushAppBuildToPlayStore').mock.calls[0][0].variables).toMatchObject({ id: 'b8', track: 'INTERNAL' });
    await waitFor(() => expect(screen.queryByTestId('release-dialog')).not.toBeInTheDocument());
  });

  it('picks Venue Studio’s builds from its own table, in the public application’s words', async () => {
    ops.q.StudioAppBuildsTable = {
      data: { appBuildsTable: { rows: [appBuild({ id: 'v1', version: '1.0.0', build_no: 'DUN-BLD-31', artifacts: [{ kind: 'AAB', name: 'v.aab', url: 'https://x/v.aab', file_id: 'f', size_mb: 1, error: '' }] })] } },
    };
    ops.q.StoreReleases = { data: { storeReleases: page() } };
    renderWithProviders(<PlayTesting app={venueApp()} />);
    expect(await screen.findByTestId('push-play_internal')).toHaveTextContent('Push to internal testing');
    fireEvent.mouseDown(screen.getByRole('combobox', { name: 'Build' }));
    expect(await screen.findByRole('option', { name: 'v1.0.0 · DUN-BLD-31' })).toBeInTheDocument();
    expect(ops.queryVars.StudioAppBuildsTable).toMatchObject({ platform: 'ANDROID', app_env: 'PRODUCTION', app: 'VENUE' });
  });

  it('picks Host Studio’s builds from the studio table, naming Host Studio', async () => {
    ops.q.StudioAppBuildsTable = {
      data: { appBuildsTable: { rows: [appBuild({ id: 'h1', version: '1.0.0', build_no: 'DUN-BLD-41', artifacts: [{ kind: 'AAB', name: 'h.aab', url: 'https://x/h.aab', file_id: 'f', size_mb: 1, error: '' }] })] } },
    };
    ops.q.StoreReleases = { data: { storeReleases: page() } };
    renderWithProviders(<PlayTesting app={studioApp('HOST', 'host-studio', 'Host Studio by Duncit')} />);
    expect(await screen.findByTestId('push-play_internal')).toHaveTextContent('Push to internal testing');
    fireEvent.mouseDown(screen.getByRole('combobox', { name: 'Build' }));
    expect(await screen.findByRole('option', { name: 'v1.0.0 · DUN-BLD-41' })).toBeInTheDocument();
    expect(ops.queryVars.StudioAppBuildsTable).toMatchObject({ app: 'HOST' });
    expect(ops.queryVars.AppBuildsTable).toBeUndefined();
  });

  it('offers closed testing only when the store has that track, in the private application’s words', async () => {
    builds();
    ops.q.StoreReleases = { data: { storeReleases: page({ tracks: ['internal'] }) } };
    renderWithProviders(<PlayTesting app={crmApp()} />);
    expect(await screen.findByTestId('push-play_internal')).toHaveTextContent('Push to organization testing');
    expect(screen.queryByTestId('push-play_closed')).not.toBeInTheDocument();
    expect(screen.getByText(/Open testing is never offered/)).toBeInTheDocument();
  });

  it('says what is missing: no builds, no connection, a store or a read that failed', async () => {
    builds([]);
    ops.q.AppBuildsTable = { ...ops.q.AppBuildsTable, error: new Error('builds offline') };
    ops.q.StoreReleases = { data: { storeReleases: page({ configured: false, error: 'HTTP 403', rows: [] }) } };
    const first = renderWithProviders(<PlayTesting app={memberApp()} />);
    expect(await screen.findByText(/There is no finished production build/)).toBeInTheDocument();
    expect(screen.getByText('builds offline')).toBeInTheDocument();
    expect(screen.getByText('HTTP 403')).toBeInTheDocument();
    expect(screen.getByText(/This store is not connected for this application/)).toBeInTheDocument();
    first.unmount();
    ops.q = {};
    const second = renderWithProviders(<PlayTesting app={memberApp()} />);
    expect(screen.getByTestId('testing-loading')).toBeInTheDocument();
    second.unmount();
    ops.q = { StoreReleases: { error: new Error('tracks offline') } };
    renderWithProviders(<PlayTesting app={memberApp()} />);
    expect(screen.getByText('tracks offline')).toBeInTheDocument();
  });

  it('does nothing on a row press: these rows have no issue to open', async () => {
    builds();
    ops.q.StoreReleases = { data: { storeReleases: page() } };
    renderWithProviders(<PlayTesting app={memberApp()} />);
    const row = (await screen.findByText('test-1')).closest('[role="row"]') as HTMLElement;
    fireEvent.click(row);
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });
});

describe('TestFlight', () => {
  const ios = () => builds([appBuild({ id: 'i1', platform: 'IOS', artifacts: [{ kind: 'IPA', name: 'a.ipa', url: 'https://x/a', file_id: 'f', size_mb: 1, error: '' }] })]);
  const seed = (over = {}) => {
    ios();
    ops.q.TestFlight = { data: { testFlight: testFlightPage(over) }, refetch: vi.fn().mockResolvedValue({}) };
  };

  it('shows Apple’s builds and groups, and gives the newest ready build to a group after confirming', async () => {
    seed();
    ops.confirm.mockResolvedValueOnce(false).mockResolvedValueOnce(true);
    renderWithProviders(<TestFlightPanel app={memberApp()} />);
    expect(await screen.findByText('In beta testing')).toBeInTheDocument();
    expect(screen.getAllByText('Expired').length).toBeGreaterThan(0);
    const add = await screen.findByTestId('testflight-add-g1');
    fireEvent.click(add);
    await waitFor(() => expect(ops.confirm).toHaveBeenCalledTimes(1));
    expect(ops.confirm.mock.calls[0][0].message).toBe('Give 1.2.0 45 VALID to Staff?');
    expect(mutation('AddTestFlightBuildToGroup')).not.toHaveBeenCalled();
    fireEvent.click(add);
    await waitFor(() => expect(ops.notifySuccess).toHaveBeenCalledWith('Build given to Staff.'));
    expect(mutation('AddTestFlightBuildToGroup')).toHaveBeenCalledWith({ variables: { app: 'DUNCIT', build_id: 'tb1', group_id: 'g1' } });
    expect(ops.q.TestFlight.refetch).toHaveBeenCalled();
  });

  it('finds a build and a group by what they are called', async () => {
    seed();
    renderWithProviders(<TestFlightPanel app={memberApp()} />);
    await screen.findByText('In beta testing');
    const [buildSearch, groupSearch] = screen.getAllByRole('textbox', { name: /search/i });
    fireEvent.change(groupSearch, { target: { value: 'frien' } });
    await waitFor(() => expect(screen.queryByText('Staff')).not.toBeInTheDocument());
    expect(screen.getByText('Friends')).toBeInTheDocument();
    fireEvent.change(buildSearch, { target: { value: '1.1.0' } });
    await waitFor(() => expect(screen.queryByText('In beta testing')).not.toBeInTheDocument());
  });

  it('keeps external testers out of the private application, and warns about an open invitation', async () => {
    seed();
    ops.confirm.mockResolvedValue(true);
    renderWithProviders(<TestFlightPanel app={crmApp()} />);
    expect(await screen.findByText(/has a public invitation link/)).toBeInTheDocument();
    expect(await screen.findByTestId('testflight-add-g2')).toBeDisabled();
    fireEvent.click(screen.getByTestId('testflight-link-g2'));
    await waitFor(() => expect(ops.notifySuccess).toHaveBeenCalledWith('Public link turned off.'));
    expect(mutation('DisableTestFlightPublicLink')).toHaveBeenCalledWith({ variables: { app: 'CRM', group_id: 'g2' } });
  });

  it('reports what Apple refused, and offers nothing to give when no build is ready', async () => {
    seed({ builds: [], groups: testFlightPage().groups });
    ops.confirm.mockResolvedValue(true);
    ops.mut.DisableTestFlightPublicLink = vi.fn().mockRejectedValue(new Error('Apple said no'));
    renderWithProviders(<TestFlightPanel app={memberApp()} />);
    expect(await screen.findByTestId('testflight-add-g1')).toBeDisabled();
    fireEvent.click(screen.getByTestId('testflight-link-g2'));
    await waitFor(() => expect(ops.notifyError).toHaveBeenCalledWith('Apple said no'));
  });

  it('says what is missing: no connection, a store or a read that failed', () => {
    seed({ configured: false, error: 'HTTP 401', builds: [], groups: [] });
    const first = renderWithProviders(<TestFlightPanel app={crmApp()} />);
    expect(screen.getByText('HTTP 401')).toBeInTheDocument();
    expect(screen.getByText(/This store is not connected/)).toBeInTheDocument();
    expect(screen.getByText(/Only internal testers in your organization/)).toBeInTheDocument();
    first.unmount();
    ops.q = {};
    const second = renderWithProviders(<TestFlightPanel app={memberApp()} />);
    expect(screen.getByTestId('testing-loading')).toBeInTheDocument();
    second.unmount();
    ops.q = { TestFlight: { error: new Error('apple offline') } };
    renderWithProviders(<TestFlightPanel app={memberApp()} />);
    expect(screen.getByText('apple offline')).toBeInTheDocument();
  });

  it('uploads a build through the release check, then reads Apple again', async () => {
    seed();
    ops.q.ReleasePreflight = { data: { releasePreflight: preflight({ target: 'TESTFLIGHT', store: 'APP_STORE' }) } };
    renderWithProviders(<TestFlightPanel app={memberApp()} />);
    fireEvent.click(await screen.findByTestId('push-testflight'));
    fireEvent.click(await screen.findByTestId('release-confirm'));
    await waitFor(() => expect(mutation('PushAppBuildToAppStore')).toHaveBeenCalled());
    await waitFor(() => expect(ops.q.TestFlight.refetch).toHaveBeenCalled());
  });
});

describe('a staged rollout', () => {
  const row = (over = {}) => releaseRow({ store: 'GOOGLE_PLAY', version: '2.0.0', status: 'ROLLING_OUT', track: 'production', rollout_pct: 10, issue: null, ...over });
  const onChanged = vi.fn();
  beforeEach(() => onChanged.mockReset());

  it('is widened to the share chosen, after confirming', async () => {
    ops.confirm.mockResolvedValueOnce(false).mockResolvedValue(true);
    renderWithProviders(<RolloutCard app={memberApp()} row={row()} onChanged={onChanged} />);
    fireEvent.mouseDown(screen.getByRole('combobox', { name: 'Share of users' }));
    fireEvent.click(await screen.findByRole('option', { name: '50%' }));
    fireEvent.click(screen.getByRole('button', { name: 'Set to 50%' }));
    await waitFor(() => expect(ops.confirm).toHaveBeenCalledTimes(1));
    expect(mutation('ChangePlayRollout')).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Set to 50%' }));
    await waitFor(() => expect(onChanged).toHaveBeenCalled());
    expect(mutation('ChangePlayRollout')).toHaveBeenCalledWith({ variables: { app: 'DUNCIT', action: 'SET', rollout_pct: 50 } });
  });

  it('is halted while it runs, resumed while it is halted, and finished either way', async () => {
    ops.confirm.mockResolvedValue(true);
    const { unmount } = renderWithProviders(<RolloutCard app={memberApp()} row={row()} onChanged={onChanged} />);
    fireEvent.click(screen.getByRole('button', { name: 'Halt rollout' }));
    await waitFor(() => expect(mutation('ChangePlayRollout')).toHaveBeenCalledWith({ variables: { app: 'DUNCIT', action: 'HALT', rollout_pct: null } }));
    unmount();
    ops.mut.ChangePlayRollout = vi.fn().mockRejectedValueOnce(new Error('There is no staged rollout.')).mockResolvedValue({ data: {} });
    renderWithProviders(<RolloutCard app={memberApp()} row={row({ status: 'HALTED', rollout_pct: null })} onChanged={onChanged} />);
    expect(screen.getByTestId('rollout-card')).toHaveTextContent('at 0%');
    fireEvent.click(screen.getByRole('button', { name: 'Resume rollout' }));
    await waitFor(() => expect(ops.notifyError).toHaveBeenCalledWith('There is no staged rollout.'));
    fireEvent.click(screen.getByRole('button', { name: 'Release to everyone' }));
    await waitFor(() => expect(mutation('ChangePlayRollout')).toHaveBeenLastCalledWith({ variables: { app: 'DUNCIT', action: 'COMPLETE', rollout_pct: null } }));
  });
});

describe('releases and their history', () => {
  it('shows the store’s own status first, and the pushes made from here in their own view', async () => {
    ops.q.StoreReleases = { data: { storeReleases: releasePage() } };
    ops.q.MobileReleaseHistory = { data: { mobileReleaseHistory: [historyEntry(), historyEntry({ id: 'h2', version: '1.0.0', build_number: '', target: 'PLAY_INTERNAL', state: 'DRAFT', distribution: '', rollout_pct: null, release_notes: '', provider_id: '', by: '', error: 'refused' })] } };
    renderWithProviders(<PlatformReleases app={memberApp()} platform="IOS" />);
    expect(await screen.findByTestId('releases-panel-app_store')).toBeInTheDocument();
    fireEvent.click(screen.getByTestId('releases-view-history'));
    expect(await screen.findByText('Push to production · 20%')).toBeInTheDocument();
    expect(screen.getByText('Submitted', { selector: '.MuiChip-label' })).toBeInTheDocument();
    expect(screen.getByText('Push to internal testing')).toBeInTheDocument();
    expect(screen.queryByText('Released', { selector: '.MuiChip-label' })).not.toBeInTheDocument();
  });

  it('shows who a private release was for, and the search finds a release by its error', async () => {
    ops.q.MobileReleaseHistory = { data: { mobileReleaseHistory: [historyEntry({ target: 'PLAY_PRODUCTION', rollout_pct: null, distribution: 'MANAGED_GOOGLE_PLAY_PRIVATE', organizations: ['LC0123abcd'] }), historyEntry({ id: 'h2', organizations: [], state: 'FAILED', version: '0.9.0', error: 'version code reused' })] } };
    renderWithProviders(<PlatformReleases app={crmApp()} platform="ANDROID" />, { initialEntries: ['/?view=history'] });
    expect(await screen.findByText('LC0123abcd')).toBeInTheDocument();
    expect(screen.getAllByText('Managed Google Play private app').length).toBe(1);
    fireEvent.change(screen.getByRole('textbox', { name: /search/i }), { target: { value: 'code reused' } });
    await waitFor(() => expect(screen.queryByText('LC0123abcd')).not.toBeInTheDocument());
    expect(screen.getByText('0.9.0')).toBeInTheDocument();
  });

  it('lists Venue Studio’s store releases in a table of its own', async () => {
    ops.q.StoreReleases = { data: { storeReleases: releasePage() } };
    renderWithProviders(<PlatformReleases app={venueApp()} platform="IOS" />);
    const panel = await screen.findByTestId('releases-panel-app_store');
    expect(within(panel).getByRole('grid')).toBeInTheDocument();
  });

  it('is empty until the first push, and says why it could not be read', async () => {
    const { unmount } = renderWithProviders(<PlatformReleases app={memberApp()} platform="ANDROID" />, { initialEntries: ['/?view=history'] });
    expect(await screen.findByText('Nothing has been released from here yet.')).toBeInTheDocument();
    unmount();
    ops.q.MobileReleaseHistory = { error: new Error('history offline') };
    renderWithProviders(<PlatformReleases app={memberApp()} platform="ANDROID" />, { initialEntries: ['/?view=history'] });
    expect(screen.getByText('history offline')).toBeInTheDocument();
  });

  it.each([
    ['builds', 'ANDROID', /Android Builds/],
    ['store-listing', 'IOS', /Duncit · Public/],
  ] as const)('opens %s for the application and platform asked for', async (section, platform, heading) => {
    renderWithProviders(<PlatformSectionView app={memberApp()} platform={platform} section={section} />);
    expect(await screen.findByRole('heading', { name: heading })).toBeInTheDocument();
  });

  it('opens testing, TestFlight and releases', async () => {
    ops.q.StoreReleases = { data: { storeReleases: releasePage() } };
    ops.q.TestFlight = { data: { testFlight: testFlightPage() } };
    const first = renderWithProviders(<PlatformSectionView app={memberApp()} platform="ANDROID" section="testing" />);
    expect(screen.getByTestId('play-testing')).toBeInTheDocument();
    first.unmount();
    const second = renderWithProviders(<PlatformSectionView app={memberApp()} platform="IOS" section="testflight" />);
    expect(screen.getByTestId('testflight-panel')).toBeInTheDocument();
    second.unmount();
    renderWithProviders(<PlatformSectionView app={memberApp()} platform="IOS" section="releases" />);
    expect(screen.getByTestId('releases-panel-app_store')).toBeInTheDocument();
  });
});
