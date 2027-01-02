import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { Route, useLocation } from 'react-router';
import { renderWithProviders } from '../testkit';
import { mutation, ops, resetOps } from '../mocks/ops';
import { configItem, crmApp, distribution, memberApp, mobilePlatform, studioApp, venueApp } from '../mocks/mobile-apps.mock';

vi.mock('@apollo/client/react', async (io) => (await import('../mocks/ops')).apolloOpsFactory(io));
vi.mock('@duncit/dialogs', async (io) => (await import('../mocks/ops')).dialogsOpsFactory(io));
vi.mock('@duncit/table', async (io) => {
  const actual = await io<typeof import('@duncit/table')>();
  const { ops: o } = await import('../mocks/ops');
  return { ...actual, useApolloTableFetch: () => async () => ({ rows: o.tableRows, total: o.tableRows.length }) };
});
vi.mock('@duncit/media-picker', async (io) => ({
  ...(await io<typeof import('@duncit/media-picker')>()),
  AttachmentUploadField: (p: { label: string; value: string[]; onChange: (v: string[]) => void }) => (
    <button type="button" onClick={() => p.onChange([...p.value, 'https://img.example.test/new.png'])}>{`${p.label}: ${p.value.length}`}</button>
  ),
}));

import SettingsSectionView from '../../src/pages/mobile-apps/settings/SettingsSectionView';
import type { SettingsSection } from '../../src/pages/mobile-apps/apps';
import { distributionSchema } from '../../src/pages/mobile-apps/settings/distribution/distribution.types';

/** Every page of an application's Settings. */

function Where() {
  const location = useLocation();
  return <span data-testid="where">{`${location.pathname}${location.search}`}</span>;
}

const mount = (section: SettingsSection, app = crmApp()) =>
  renderWithProviders(<></>, {
    routes: <Route path="*" element={<><SettingsSectionView app={app} section={section} /><Where /></>} />,
  });

const settings = { last_reported_at: null, last_reported_by: null, app_store_configured: true, app_store_bundle_id: 'test.example.crm', ios_signing: null };

beforeEach(() => resetOps());

describe('Environment Variables', () => {
  it('lists every setting by kind, with where it is kept and whether it is there — never a value', () => {
    ops.q.MobileAppConfig = {
      data: {
        mobileAppConfig: [
          configItem(),
          configItem({ key: 'GOOGLE_PLAY_CRM_SERVICE_ACCOUNT_JSON', label: 'CRM key', configured: false }),
          configItem({ key: 'ANDROID_UPLOAD_KEYSTORE_BASE64', label: 'Upload keystore', kind: 'CODE_SIGNING', source: 'GITHUB_SECRET', configured: null, section: '' }),
          configItem({ key: 'EXPO_PUBLIC_API_URL', label: 'Backend URL', kind: 'BUILD_TIME', source: 'WORKFLOW', configured: undefined, section: '' }),
        ],
      },
    };
    mount('environment');
    expect(screen.getByRole('heading', { name: 'Store credentials' })).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Runtime configuration' })).not.toBeInTheDocument();
    expect(screen.getByTestId('config-item-GOOGLE_PLAY_PACKAGE_NAME')).toHaveTextContent('Set');
    expect(screen.getByTestId('config-item-GOOGLE_PLAY_CRM_SERVICE_ACCOUNT_JSON')).toHaveTextContent('Missing');
    expect(screen.getByTestId('config-item-ANDROID_UPLOAD_KEYSTORE_BASE64')).toHaveTextContent('Kept outside this server');
    expect(screen.getByTestId('config-item-EXPO_PUBLIC_API_URL')).toHaveTextContent('Build workflow');
    fireEvent.click(screen.getByRole('button', { name: 'Open Package Name' }));
    expect(screen.getByTestId('where')).toHaveTextContent('/?section=GOOGLE_PLAY');
  });

  it('waits, and says why it could not be read', () => {
    const { unmount } = mount('environment');
    expect(screen.getByTestId('config-loading')).toBeInTheDocument();
    unmount();
    ops.q.MobileAppConfig = { error: new Error('config offline') };
    mount('environment');
    expect(screen.getByText('config offline')).toBeInTheDocument();
  });
});

describe('Credentials', () => {
  beforeEach(() => {
    ops.q.MobileAppConfig = {
      data: { mobileAppConfig: [configItem(), configItem({ key: 'APP_STORE_CONNECT_KEY_ID', label: 'Key ID', platform: 'IOS', section: 'APP_STORE_CONNECT' }), configItem({ key: 'TWILIO', kind: 'RUNTIME' })] },
    };
  });

  it('shows each store’s references, the shared account, and what the last test answered', () => {
    mount('credentials', crmApp({ ios: mobilePlatform({ platform: 'IOS', identifier: '', connection_ok: false, connection_message: 'HTTP 403', store_configured: false }) }));
    const android = within(screen.getByTestId('credentials-android'));
    expect(android.getByText('test.example.crm')).toBeInTheDocument();
    expect(android.getByText(/same provider account as the other application/)).toBeInTheDocument();
    expect(android.getByText(/Connected to test\.example\.app Tested by ops@example\.test/)).toBeInTheDocument();
    expect(android.queryByTestId('config-item-TWILIO')).not.toBeInTheDocument();
    const ios = within(screen.getByTestId('credentials-ios'));
    expect(ios.getByTestId('config-item-APP_STORE_CONNECT_KEY_ID')).toBeInTheDocument();
    expect(ios.getByText(/HTTP 403/)).toBeInTheDocument();
    expect(ios.getByText('None')).toBeInTheDocument();
    expect(ios.getByRole('button', { name: 'Test connection' })).toBeDisabled();
    expect(ios.queryByText(/same provider account/)).not.toBeInTheDocument();
  });

  it('tests a connection, and reports the store’s answer either way', async () => {
    ops.mut.TestMobileConnection = vi
      .fn()
      .mockResolvedValueOnce({ data: { testMobileConnection: { ok: true, message: 'Connected to com.x', details: [] } } })
      .mockResolvedValueOnce({ data: { testMobileConnection: { ok: false, message: 'HTTP 404', details: [] } } })
      .mockResolvedValueOnce({ data: {} })
      .mockRejectedValueOnce(new Error('server offline'));
    mount('credentials', memberApp({ android: mobilePlatform({ connection_checked_at: null }) }));
    const card = within(screen.getByTestId('credentials-android'));
    expect(card.getByText('The connection has not been tested yet.')).toBeInTheDocument();
    const button = card.getByRole('button', { name: 'Test connection' });
    fireEvent.click(button);
    await waitFor(() => expect(ops.notifySuccess).toHaveBeenCalledWith('Connected to com.x'));
    expect(mutation('TestMobileConnection')).toHaveBeenCalledWith({ variables: { app: 'DUNCIT', platform: 'ANDROID' } });
    fireEvent.click(button);
    await waitFor(() => expect(ops.notifyError).toHaveBeenCalledWith('HTTP 404'));
    fireEvent.click(button);
    await waitFor(() => expect(ops.notifyError).toHaveBeenCalledWith('Connection failed'));
    fireEvent.click(button);
    await waitFor(() => expect(ops.notifyError).toHaveBeenCalledWith('server offline'));
  });

  it('waits, and says why it could not be read', () => {
    ops.q = {};
    const { unmount } = mount('credentials');
    expect(screen.getByTestId('credentials-loading')).toBeInTheDocument();
    unmount();
    ops.q.MobileAppConfig = { error: new Error('config offline') };
    mount('credentials');
    expect(screen.getByText('config offline')).toBeInTheDocument();
  });
});

describe('Signing', () => {
  beforeEach(() => {
    ops.q.MobileAppConfig = { data: { mobileAppConfig: [configItem({ key: 'ANDROID_UPLOAD_KEY_ALIAS', label: 'Key alias', kind: 'CODE_SIGNING', source: 'GITHUB_SECRET', section: '', configured: null })] } };
    ops.q.AppBuildSettings = { data: { appBuildSettings: settings } };
  });

  it('shows the upload key’s references and the certificate a build was last seen signed with', () => {
    mount('signing', memberApp());
    const android = within(screen.getByTestId('signing-android'));
    expect(android.getByText('Last seen on DUN-BLD-1.')).toBeInTheDocument();
    expect(android.getByText('AA:BB')).toBeInTheDocument();
    expect(android.getByTestId('config-item-ANDROID_UPLOAD_KEY_ALIAS')).toBeInTheDocument();
    expect(screen.getByTestId('signing-ios')).toBeInTheDocument();
  });

  it('says when no build has reported its certificate', () => {
    mount('signing', memberApp({ android: mobilePlatform({ signing_fingerprint: '', signing_fingerprint_build_no: '' }) }));
    expect(screen.getByText(/No build has reported its signing certificate yet/)).toBeInTheDocument();
  });

  it('waits for both reads, and says why either failed', () => {
    ops.q.AppBuildSettings = {};
    const first = mount('signing');
    expect(screen.getByTestId('signing-loading')).toBeInTheDocument();
    first.unmount();
    ops.q.MobileAppConfig = {};
    const second = mount('signing');
    expect(screen.getByTestId('signing-loading')).toBeInTheDocument();
    second.unmount();
    ops.q.AppBuildSettings = { error: new Error('settings offline') };
    const third = mount('signing');
    expect(screen.getByText('settings offline')).toBeInTheDocument();
    third.unmount();
    ops.q.MobileAppConfig = { error: new Error('config offline') };
    mount('signing');
    expect(screen.getByText('config offline')).toBeInTheDocument();
  });
});

describe('Distribution', () => {
  const seed = (over: Parameters<typeof distribution>[0] = {}, refetch = vi.fn().mockResolvedValue({})) => {
    ops.q.MobileDistribution = { data: { mobileDistribution: distribution(over) }, refetch };
    return refetch;
  };

  it('has nothing to set for the public application', () => {
    mount('distribution', memberApp());
    expect(screen.getByTestId('distribution-public')).toHaveTextContent('Duncit is distributed publicly');
    expect(screen.queryByTestId('distribution-android')).not.toBeInTheDocument();
  });

  it('guides each store’s own setup, with its official pages and what its ID is not', () => {
    seed();
    mount('distribution');
    const google = within(screen.getByTestId('distribution-guide-android'));
    expect(google.getAllByRole('listitem')).toHaveLength(7);
    expect(google.getByRole('link', { name: 'Google Play Console' })).toHaveAttribute('href', 'https://play.google.com/console');
    expect(google.getByText(/not the Play Console developer account ID/)).toBeInTheDocument();
    const apple = within(screen.getByTestId('distribution-guide-ios'));
    expect(apple.getByRole('link', { name: 'Apple: set distribution methods' })).toHaveAttribute('href', expect.stringContaining('set-distribution-methods'));
    expect(apple.getByText(/not the Team ID, the Issuer ID, the D-U-N-S Number or the bundle ID/)).toBeInTheDocument();
    expect(apple.getByText(/does not let the distribution method change after approval/)).toBeInTheDocument();
  });

  it('shows a person’s confirmation as a person’s, and the public page as the store’s', () => {
    seed();
    mount('distribution');
    const facts = within(within(screen.getByTestId('distribution-android')).getByTestId('verification-facts'));
    expect(facts.getByText('A person, in the store’s console')).toBeInTheDocument();
    expect(facts.getByText(/ops@example\.test/)).toBeInTheDocument();
    expect(facts.getByText('None found')).toBeInTheDocument();
  });

  it('says what is not verified, and when the application turned out to be public', () => {
    seed({ state: 'PUBLICLY_VISIBLE', confirmed_at: null, public_visibility: 'YES', public_checked_at: null, public_detail: 'Google Play shows a public page.' });
    mount('distribution');
    const card = within(screen.getByTestId('distribution-android'));
    expect(card.getByText(/can be found publicly\. Google Play shows a public page\./)).toBeInTheDocument();
    expect(card.getByText('Not verified')).toBeInTheDocument();
    expect(card.getAllByText('Never')).toHaveLength(2);
  });

  it('saves the organizations and the setup, and re-reads what was stored', async () => {
    const refetch = seed();
    mount('distribution');
    const form = within(screen.getByTestId('distribution-form-android'));
    expect(form.queryByText('You have unsaved changes')).not.toBeInTheDocument();
    // Enrollment and the restriction hold a release back; managed testing is only a record.
    expect(form.getByRole('combobox', { name: 'Android Enterprise enrollment' })).toHaveAccessibleDescription('A release stays blocked until this step is marked confirmed.');
    expect(form.getByRole('combobox', { name: 'Managed Google Play restriction' })).toHaveAccessibleDescription('A release stays blocked until this step is marked confirmed.');
    expect(form.getByRole('combobox', { name: 'Managed testing' })).toHaveAccessibleDescription('Kept as a record of progress. It does not block a release.');
    fireEvent.click(form.getByRole('button', { name: 'Add organization' }));
    const ids = form.getAllByLabelText(/^Organization ID/);
    fireEvent.change(ids[1], { target: { value: 'C0123wxyz' } });
    expect(await form.findByText('You have unsaved changes')).toBeInTheDocument();
    fireEvent.mouseDown(form.getByRole('combobox', { name: 'Managed testing' }));
    fireEvent.click(await screen.findByRole('option', { name: 'In progress' }));
    fireEvent.click(form.getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(mutation('UpdateMobileDistribution')).toHaveBeenCalled());
    expect(mutation('UpdateMobileDistribution').mock.calls[0][0].variables).toEqual({
      app: 'CRM',
      platform: 'ANDROID',
      input: {
        organizations: [
          { organization_id: 'LC0123abcd', name: 'Duncit', description: 'Head office' },
          { organization_id: 'C0123wxyz', name: '', description: '' },
        ],
        enrollment_status: 'CONFIRMED',
        distribution_status: 'CONFIRMED',
        management_status: 'IN_PROGRESS',
      },
    });
    await waitFor(() => expect(refetch).toHaveBeenCalled());
    expect(ops.notifySuccess).toHaveBeenCalledWith('Distribution saved.');
  });

  it('refuses an ID that is not one, and the same one twice', async () => {
    seed({ organizations: [] });
    mount('distribution');
    const form = within(screen.getByTestId('distribution-form-android'));
    fireEvent.click(form.getByRole('button', { name: 'Add organization' }));
    fireEvent.change(form.getByLabelText(/^Organization ID/), { target: { value: 'com.duncit.crm' } });
    fireEvent.click(form.getByRole('button', { name: 'Save' }));
    expect(await form.findByText(/starts with a capital letter and has no dots/)).toBeInTheDocument();
    fireEvent.change(form.getByLabelText(/^Organization ID/), { target: { value: 'LC0123abcd' } });
    fireEvent.click(form.getByRole('button', { name: 'Add organization' }));
    fireEvent.change(form.getAllByLabelText(/^Organization ID/)[1], { target: { value: 'LC0123abcd' } });
    fireEvent.click(form.getByRole('button', { name: 'Save' }));
    expect(await form.findByText('This organization is already listed.')).toBeInTheDocument();
    expect(mutation('UpdateMobileDistribution')).not.toHaveBeenCalled();
    fireEvent.click(form.getByRole('button', { name: 'Remove organization 2' }));
    expect(form.getAllByLabelText(/^Organization ID/)).toHaveLength(1);
  });

  it('holds an Apple ID to Apple’s shape, and any text to its length', () => {
    const schema = distributionSchema('IOS', { idFormat: 'id', idTwice: 'twice', tooLong: 'long' });
    const base = { enrollment_status: 'NOT_STARTED', distribution_status: 'NOT_STARTED', management_status: 'NOT_STARTED' } as const;
    const ok = (organization_id: string, name = '') => schema.safeParse({ ...base, organizations: [{ organization_id, name, description: '' }] }).success;
    expect(ok('2168850')).toBe(true);
    expect(ok('com.duncit.crm')).toBe(false);
    expect(ok('69a6de70-03db')).toBe(false);
    expect(ok('2168850', 'x'.repeat(201))).toBe(false);
  });

  it('verifies only after a person says they looked, and reports a refusal with the check it made', async () => {
    const refetch = seed();
    ops.confirm.mockResolvedValueOnce(false).mockResolvedValue(true);
    ops.mut.ConfirmMobileDistribution = vi.fn().mockResolvedValueOnce({ data: {} }).mockRejectedValueOnce(new Error('This application is public.'));
    mount('distribution');
    const google = within(screen.getByTestId('distribution-android'));
    const verify = google.getByRole('button', { name: 'Verify organization' });
    fireEvent.click(verify);
    await waitFor(() => expect(ops.confirm).toHaveBeenCalledTimes(1));
    expect(ops.confirm.mock.calls[0][0].message).toContain('Play Console');
    expect(mutation('ConfirmMobileDistribution')).not.toHaveBeenCalled();
    fireEvent.click(verify);
    await waitFor(() => expect(ops.notifySuccess).toHaveBeenCalledWith('Distribution confirmed.'));
    fireEvent.click(within(screen.getByTestId('distribution-ios')).getByRole('button', { name: 'Verify organization' }));
    await waitFor(() => expect(ops.notifyError).toHaveBeenCalledWith('This application is public.'));
    expect(ops.confirm.mock.calls[2][0].message).toContain('App Store Connect');
    expect(refetch).toHaveBeenCalledTimes(2);
  });

  it('checks the public page on its own', async () => {
    seed({ public_visibility: 'UNKNOWN' });
    mount('distribution');
    const google = within(screen.getByTestId('distribution-android'));
    expect(google.getByText('Not known')).toBeInTheDocument();
    fireEvent.click(google.getByRole('button', { name: 'Check public page' }));
    await waitFor(() => expect(mutation('CheckMobileVisibility')).toHaveBeenCalledWith({ variables: { app: 'CRM', platform: 'ANDROID' } }));
    await waitFor(() => expect(ops.notifySuccess).toHaveBeenCalledWith('Public page checked.'));
  });

  it('waits, and says why it could not be read', () => {
    const { unmount } = mount('distribution');
    expect(screen.getAllByTestId('distribution-loading')).toHaveLength(2);
    unmount();
    ops.q.MobileDistribution = { error: new Error('distribution offline') };
    mount('distribution');
    expect(screen.getAllByText('distribution offline')).toHaveLength(2);
  });
});

describe('General', () => {
  const report = { provable_builds: 2, ambiguous_builds: 1, mismatched_builds: 1, unowned_issues: 0, unowned_signing: 0, needs_review: [
    { id: '1', label: 'DUN-BLD-5 v1 com.duncit.crm', reason: 'OTHER_IDENTIFIER' },
    { id: '2', label: 'DUN-BLD-2 v0 —', reason: 'NO_IDENTIFIER' },
  ] };

  it('names the application, and keeps what only the public one has out of the private one', () => {
    ops.q.AppBuildSettings = { data: { appBuildSettings: settings } };
    const { unmount } = mount('general', crmApp({ android: mobilePlatform({ identifier: '', distribution: 'MANAGED_GOOGLE_PLAY_PRIVATE' }), ios: mobilePlatform({ platform: 'IOS', identifier: '', distribution: 'APPLE_CUSTOM_APP' }) }));
    const identity = screen.getByTestId('app-identity');
    expect(identity).toHaveTextContent('Organization only');
    expect(identity).toHaveTextContent('Managed Google Play private app');
    expect(within(identity).getAllByText('None')).toHaveLength(2);
    expect(screen.queryByTestId('website-screens')).not.toBeInTheDocument();
    expect(screen.queryByTestId('ownership-card')).not.toBeInTheDocument();
    unmount();
    mount('general', memberApp());
    expect(screen.getByTestId('website-screens')).toBeInTheDocument();
    expect(screen.getByTestId('ownership-card')).toBeInTheDocument();
  });

  it('keeps the member app’s website screens and record ownership out of Venue Studio, public as it is', () => {
    ops.q.AppBuildSettings = { data: { appBuildSettings: settings } };
    mount('general', venueApp());
    const identity = screen.getByTestId('app-identity');
    expect(identity).toHaveTextContent('Venue Studio by Duncit');
    expect(identity).toHaveTextContent('Public application');
    expect(identity).toHaveTextContent('test.example.venue');
    expect(screen.queryByTestId('website-screens')).not.toBeInTheDocument();
    expect(screen.queryByTestId('ownership-card')).not.toBeInTheDocument();
  });

  it.each([
    ['HOST', 'host-studio', 'Host Studio by Duncit'],
    ['CLUB', 'club-studio', 'Club Admin Studio by Duncit'],
    ['BRAND', 'brand-studio', 'Brand Studio by Duncit'],
    ['GIG', 'gig-jobs', 'Gig Jobs by Duncit'],
  ])('reads %s’s own settings and environment, public like Venue Studio', (app, slug, name) => {
    ops.q.AppBuildSettings = { data: { appBuildSettings: settings } };
    ops.q.MobileAppConfig = { data: { mobileAppConfig: [] } };
    const { unmount } = mount('general', studioApp(app, slug, name));
    const identity = screen.getByTestId('app-identity');
    expect(identity).toHaveTextContent(name);
    expect(identity).toHaveTextContent('Public application');
    expect(ops.queryVars.AppBuildSettings).toEqual({ app });
    expect(screen.queryByTestId('website-screens')).not.toBeInTheDocument();
    unmount();
    mount('environment', studioApp(app, slug, name));
    expect(ops.queryVars.MobileAppConfig).toEqual({ app });
  });

  it('says why the settings could not be read', () => {
    ops.q.AppBuildSettings = { error: new Error('settings offline') };
    mount('general');
    expect(screen.getByText('settings offline')).toBeInTheDocument();
  });

  it('saves the websites’ screens on their own, without touching either store’s listing', async () => {
    ops.q.StoreListing = { data: { storeListing: { website_screenshots: ['https://img.example.test/a.png'] } } };
    ops.mut.UpdateStoreListing = vi.fn().mockResolvedValueOnce({ data: {} }).mockRejectedValueOnce(new Error('too many'));
    mount('general', memberApp());
    const card = within(screen.getByTestId('website-screens'));
    fireEvent.click(card.getByRole('button', { name: /: 1$/ }));
    fireEvent.click(card.getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(ops.notifySuccess).toHaveBeenCalledWith('Store listing saved.'));
    expect(mutation('UpdateStoreListing')).toHaveBeenCalledWith({ variables: { input: { website_screenshots: ['https://img.example.test/a.png', 'https://img.example.test/new.png'] } } });
    fireEvent.click(card.getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(ops.notifyError).toHaveBeenCalledWith('too many'));
  });

  it('says why the websites’ screens could not be read', () => {
    ops.q.StoreListing = { error: new Error('listing offline') };
    mount('general', memberApp());
    expect(screen.getByText('listing offline')).toBeInTheDocument();
  });

  it('reports record ownership as a dry run, and applies only what is proven', async () => {
    const refetch = vi.fn().mockResolvedValue({});
    ops.q.MobileOwnership = { data: { mobileOwnershipReport: report }, refetch };
    ops.confirm.mockResolvedValueOnce(false).mockResolvedValue(true);
    ops.mut.ApplyMobileOwnership = vi.fn().mockResolvedValueOnce({ data: {} }).mockRejectedValueOnce(new Error('refused'));
    mount('general', memberApp());
    const card = within(screen.getByTestId('ownership-card'));
    expect(card.getByTestId('ownership-review')).toHaveTextContent('The identifier belongs to the other application');
    const apply = card.getByRole('button', { name: 'Record proven builds' });
    fireEvent.click(apply);
    await waitFor(() => expect(ops.confirm).toHaveBeenCalledTimes(1));
    expect(mutation('ApplyMobileOwnership')).not.toHaveBeenCalled();
    fireEvent.click(apply);
    await waitFor(() => expect(refetch).toHaveBeenCalled());
    expect(ops.notifySuccess).toHaveBeenCalledWith('Ownership recorded.');
    fireEvent.click(apply);
    await waitFor(() => expect(ops.notifyError).toHaveBeenCalledWith('refused'));
  });

  it('has nothing to apply when nothing is proven, and says why it could not be read', () => {
    ops.q.MobileOwnership = { data: { mobileOwnershipReport: { ...report, provable_builds: 0, needs_review: [] } } };
    const { unmount } = mount('general', memberApp());
    const card = within(screen.getByTestId('ownership-card'));
    expect(card.getByRole('button', { name: 'Record proven builds' })).toBeDisabled();
    expect(card.queryByTestId('ownership-review')).not.toBeInTheDocument();
    unmount();
    ops.q.MobileOwnership = { error: new Error('report offline') };
    mount('general', memberApp());
    expect(screen.getByText('report offline')).toBeInTheDocument();
  });
});

describe('Notifications and Audit Logs', () => {
  it('opens the application’s own channels and notices', () => {
    ops.q.SlackConfigured = { data: { slackConfigured: false } };
    mount('notifications');
    expect(screen.getByTestId('build-channels')).toBeInTheDocument();
    expect(screen.getByTestId('release-notices-card')).toBeInTheDocument();
  });

  it('lists what was done, by whom, in words — and an action it does not know by its name', async () => {
    ops.tableRows = [
      { id: 'a1', app: 'CRM', platform: 'IOS', action: 'DISTRIBUTION_CONFIRMED', summary: 'LC0123abcd', actor: 'ops@example.test', created_at: '2026-01-02T10:00:00.000Z' },
      { id: 'a2', app: 'CRM', platform: null, action: 'SOMETHING_NEW', summary: '', actor: '', created_at: '2026-01-01T10:00:00.000Z' },
      { id: 'a3', app: 'CRM', platform: 'ANDROID', action: 'LISTING_PUBLISHED', summary: 'listing sent to Google Play', actor: 'ops@example.test', created_at: '2026-01-03T10:00:00.000Z' },
    ];
    mount('audit');
    expect(await screen.findByText('Distribution confirmed')).toBeInTheDocument();
    expect(screen.getByText('LC0123abcd')).toBeInTheDocument();
    expect(screen.getByText('Store listing sent to the store')).toBeInTheDocument();
    expect(screen.getAllByText('ops@example.test')).toHaveLength(2);
    expect(screen.getByText('SOMETHING_NEW')).toBeInTheDocument();
    expect(screen.getAllByText('—').length).toBeGreaterThanOrEqual(3);
  });
});
