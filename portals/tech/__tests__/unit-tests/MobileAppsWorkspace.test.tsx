import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { Route, useLocation } from 'react-router';
import { renderWithProviders } from '../testkit';
import { ops, resetOps } from '../mocks/ops';
import { crmApp, memberApp, mobilePlatform, venueApp } from '../mocks/mobile-apps.mock';

vi.mock('@apollo/client/react', async (io) => (await import('../mocks/ops')).apolloOpsFactory(io));
vi.mock('@duncit/dialogs', async (io) => (await import('../mocks/ops')).dialogsOpsFactory(io));
// The pages inside a workspace have suites of their own; here only which one opens matters.
vi.mock('../../src/pages/mobile-apps/platform/PlatformSectionView', () => ({
  default: (p: { app: { app: string }; platform: string; section: string }) => <p data-testid="section">{`${p.app.app} ${p.platform} ${p.section}`}</p>,
}));
vi.mock('../../src/pages/mobile-apps/installs', () => ({
  default: (p: { app: { app: string } }) => <p data-testid="section">{`${p.app.app} installs`}</p>,
}));
vi.mock('../../src/pages/mobile-apps/settings/SettingsSectionView', () => ({
  default: (p: { app: { app: string }; section: string }) => <p data-testid="section">{`${p.app.app} settings ${p.section}`}</p>,
}));

import MobileAppsPage from '../../src/pages/mobile-apps';
import AppWorkspacePage from '../../src/pages/mobile-apps/AppWorkspace';
import MovedTo from '../../src/components/MovedTo';
import { APP_OF_SLUG, appPath, sectionsOf, SLUG_OF_APP, switchAppPath } from '../../src/pages/mobile-apps/apps';
import EnvironmentSwitch from '../../src/pages/environment/EnvironmentSwitch';

/** Tech → Mobile Applications: the overview of both apps, and each one's workspace. */

function Where() {
  const location = useLocation();
  return <span data-testid="where">{`${location.pathname}${location.search}`}</span>;
}

const mount = (entry: string) =>
  renderWithProviders(<></>, {
    initialEntries: [entry],
    routes: (
      <>
        <Route path="/mobile-apps" element={<><MobileAppsPage /><Where /></>} />
        <Route path="/mobile-apps/:slug/:tab?/:section?" element={<><AppWorkspacePage /><Where /></>} />
        <Route path="/old" element={<MovedTo to="/mobile-apps/duncit/android/builds" />} />
      </>
    ),
  });

const seed = (apps = [memberApp(), crmApp()]) => {
  ops.q = { MobileApps: { data: { mobileApps: apps } } };
};
const where = () => screen.getByTestId('where').textContent;

beforeEach(() => {
  resetOps();
  seed();
});

describe('Mobile Applications overview', () => {
  it('shows both applications, told apart by who each is for', async () => {
    mount('/mobile-apps');
    const member = await screen.findByTestId('mobile-app-card-duncit');
    const crm = screen.getByTestId('mobile-app-card-duncit-crm');
    expect(within(member).getByText('Public application')).toBeInTheDocument();
    expect(within(crm).getByText('Organization only')).toBeInTheDocument();
    expect(within(crm).getByText('Private distribution')).toBeInTheDocument();
    expect(within(member).queryByText('Organization setup')).not.toBeInTheDocument();
    expect(within(crm).getAllByText('Confirmed by a person')).toHaveLength(2);
    expect(within(member).getAllByText('1.2.0 (45)')).toHaveLength(2);
    expect(within(member).getAllByText(/^1\.1\.0 \(40\) · /)).toHaveLength(2);
  });

  it('opens the application managed', async () => {
    mount('/mobile-apps');
    fireEvent.click(await screen.findByRole('button', { name: 'Manage Duncit CRM' }));
    await waitFor(() => expect(where()).toBe('/mobile-apps/duncit-crm/overview'));
  });

  it('never says more about a store than was checked', async () => {
    seed([
      memberApp({
        android: mobilePlatform({ store_configured: false, latest_build: null, latest_release: null, open_issues: 2 }),
        ios: mobilePlatform({ platform: 'IOS', connection_ok: null, latest_build: { ...mobilePlatform().latest_build!, status: 'RUNNING', build_number: '' }, latest_release: { build_no: 'x', version: '1.0.0', build_number: '', at: null } }),
      }),
      crmApp({ android: mobilePlatform({ connection_ok: false }), ios: mobilePlatform({ platform: 'IOS', connection_ok: undefined }) }),
    ]);
    mount('/mobile-apps');
    const android = within((await screen.findAllByTestId('platform-facts-android'))[0]);
    const ios = within(screen.getAllByTestId('platform-facts-ios')[0]);
    expect(android.getByText('Not configured')).toBeInTheDocument();
    expect(android.getAllByText('None')).toHaveLength(3);
    expect(android.getByText('2')).toBeInTheDocument();
    expect(ios.getByText('Not tested yet')).toBeInTheDocument();
    expect(ios.getByText('1.2.0')).toBeInTheDocument();
    expect(ios.getByText('1.0.0')).toBeInTheDocument();
    expect(within(screen.getAllByTestId('platform-facts-android')[1]).getByText('Connection failed')).toBeInTheDocument();
    expect(within(screen.getAllByTestId('platform-facts-ios')[1]).getByText('Not tested yet')).toBeInTheDocument();
  });

  it('shows a placeholder while loading, and the reason when it cannot', () => {
    ops.q = { MobileApps: { loading: true } };
    const { unmount } = mount('/mobile-apps');
    expect(screen.queryByTestId('mobile-app-card-duncit')).not.toBeInTheDocument();
    unmount();
    ops.q = { MobileApps: { error: new Error('apps offline') } };
    mount('/mobile-apps');
    expect(screen.getByText('apps offline')).toBeInTheDocument();
  });

  it('shows nothing when the answer holds no application', () => {
    ops.q = {};
    mount('/mobile-apps');
    expect(screen.getByTestId('mobile-apps-page')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Manage/ })).not.toBeInTheDocument();
  });
});

describe('an application’s workspace', () => {
  it('names the application and who it is for on every page, with the notice on the private one only', async () => {
    const { unmount } = mount('/mobile-apps/duncit-crm/android/builds');
    expect(await screen.findByTestId('mobile-app-name')).toHaveTextContent('Duncit CRM');
    expect(screen.getByTestId('mobile-app-private-notice')).toHaveTextContent('exclusively intended for authorized organization members');
    expect(screen.getByTestId('section')).toHaveTextContent('CRM ANDROID builds');
    unmount();
    mount('/mobile-apps/duncit/ios/testflight');
    expect(await screen.findByTestId('mobile-app-name')).toHaveTextContent('Duncit');
    expect(screen.queryByTestId('mobile-app-private-notice')).not.toBeInTheDocument();
    expect(screen.getByTestId('section')).toHaveTextContent('DUNCIT IOS testflight');
  });

  it('switches to the same page of the other application, and ignores a press on the one already open', async () => {
    mount('/mobile-apps/duncit/android/builds');
    fireEvent.click(await screen.findByTestId('mobile-app-switch-duncit'));
    expect(where()).toBe('/mobile-apps/duncit/android/builds');
    fireEvent.click(screen.getByTestId('mobile-app-switch-duncit-crm'));
    await waitFor(() => expect(where()).toBe('/mobile-apps/duncit-crm/android/builds'));
    expect(screen.getByTestId('section')).toHaveTextContent('CRM ANDROID builds');
  });

  it('opens Venue Studio as a public application of its own, and switches to it from either of the others', async () => {
    seed([memberApp(), crmApp(), venueApp()]);
    const { unmount } = mount('/mobile-apps/venue-studio/ios/testflight');
    expect(await screen.findByTestId('mobile-app-name')).toHaveTextContent('Venue Studio by Duncit');
    expect(screen.queryByTestId('mobile-app-private-notice')).not.toBeInTheDocument();
    expect(screen.getByTestId('section')).toHaveTextContent('VENUE IOS testflight');
    expect(screen.getByTestId('mobile-app-switch-venue-studio')).toHaveTextContent('Venue Studio');
    unmount();
    mount('/mobile-apps/duncit-crm/settings/signing');
    fireEvent.click(await screen.findByTestId('mobile-app-switch-venue-studio'));
    await waitFor(() => expect(where()).toBe('/mobile-apps/venue-studio/settings/signing'));
    expect(screen.getByTestId('section')).toHaveTextContent('VENUE settings signing');
  });

  it('opens each tab at its first page, and each page under it', async () => {
    mount('/mobile-apps/duncit/overview');
    fireEvent.click(await screen.findByTestId('mobile-app-tab-ios'));
    await waitFor(() => expect(where()).toBe('/mobile-apps/duncit/ios/builds'));
    fireEvent.click(screen.getByTestId('mobile-app-section-releases'));
    await waitFor(() => expect(where()).toBe('/mobile-apps/duncit/ios/releases'));
    fireEvent.click(screen.getByTestId('mobile-app-tab-installs'));
    await waitFor(() => expect(where()).toBe('/mobile-apps/duncit/installs'));
    expect(screen.getByTestId('section')).toHaveTextContent('DUNCIT installs');
    expect(screen.queryByTestId('mobile-app-section-builds')).not.toBeInTheDocument();
    fireEvent.click(screen.getByTestId('mobile-app-tab-settings'));
    await waitFor(() => expect(where()).toBe('/mobile-apps/duncit/settings/general'));
    fireEvent.click(screen.getByTestId('mobile-app-tab-overview'));
    await waitFor(() => expect(where()).toBe('/mobile-apps/duncit/overview'));
    expect(screen.getByTestId('mobile-app-overview')).toBeInTheDocument();
  });

  it.each([
    ['/mobile-apps/unknown', '/mobile-apps'],
    ['/mobile-apps/duncit', '/mobile-apps/duncit/overview'],
    ['/mobile-apps/duncit/nowhere', '/mobile-apps/duncit/overview'],
    ['/mobile-apps/duncit/overview/extra', '/mobile-apps/duncit/overview'],
    ['/mobile-apps/duncit/installs/extra', '/mobile-apps/duncit/overview'],
    ['/mobile-apps/duncit/android', '/mobile-apps/duncit/android/builds'],
    ['/mobile-apps/duncit/ios/testing', '/mobile-apps/duncit/ios/builds'],
    ['/mobile-apps/duncit-crm/settings/nowhere', '/mobile-apps/duncit-crm/settings/general'],
  ])('opens the nearest page that exists for %s', async (entry, expected) => {
    mount(entry);
    await waitFor(() => expect(where()).toBe(expected));
  });

  it('shows a placeholder, the reason, or that there is no such application', () => {
    ops.q = { MobileApps: { loading: true } };
    const first = mount('/mobile-apps/duncit/overview');
    expect(screen.queryByTestId('mobile-app-duncit')).not.toBeInTheDocument();
    first.unmount();
    ops.q = { MobileApps: { error: new Error('apps offline') } };
    const second = mount('/mobile-apps/duncit/overview');
    expect(screen.getByText('apps offline')).toBeInTheDocument();
    second.unmount();
    seed([crmApp()]);
    mount('/mobile-apps/duncit/overview');
    expect(screen.queryByTestId('mobile-app-duncit')).not.toBeInTheDocument();
  });
});

describe('an application’s overview', () => {
  it('says nothing is wrong by saying nothing', async () => {
    mount('/mobile-apps/duncit/overview');
    expect(await screen.findByTestId('mobile-app-overview')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Open' })).not.toBeInTheDocument();
  });

  it('names what stops a release, and opens the page that fixes it', async () => {
    seed([
      memberApp(),
      crmApp({
        android: mobilePlatform({ store_configured: false, distribution_state: 'NOT_CONFIGURED' }),
        ios: mobilePlatform({ platform: 'IOS', distribution_state: 'PUBLICLY_VISIBLE', open_issues: 1 }),
      }),
    ]);
    mount('/mobile-apps/duncit-crm/overview');
    expect(await screen.findByText(/^Android: the store is not connected/)).toBeInTheDocument();
    expect(screen.getByText(/^Android: the organization setup is not finished/)).toBeInTheDocument();
    expect(screen.getByText(/^iOS: this private application has a public store page/)).toBeInTheDocument();
    expect(screen.getByText(/^iOS: a release needs attention/)).toBeInTheDocument();
    fireEvent.click(screen.getAllByRole('button', { name: 'Open' })[3]);
    await waitFor(() => expect(where()).toBe('/mobile-apps/duncit-crm/ios/releases'));
  });

  it('asks for the confirmation that is still missing', async () => {
    seed([memberApp(), crmApp({ ios: mobilePlatform({ platform: 'IOS', distribution_state: 'NEEDS_CONFIRMATION' }) })]);
    mount('/mobile-apps/duncit-crm/overview');
    expect(await screen.findByText(/^iOS: the organization setup is not finished/)).toBeInTheDocument();
  });
});

describe('addresses', () => {
  it('are built from their parts, and keep their place across applications', () => {
    expect(appPath('duncit')).toBe('/mobile-apps/duncit/overview');
    expect(appPath('duncit-crm', 'ios', 'releases')).toBe('/mobile-apps/duncit-crm/ios/releases');
    expect(switchAppPath('/mobile-apps/duncit/settings/signing', 'duncit-crm')).toBe('/mobile-apps/duncit-crm/settings/signing');
    expect(appPath('venue-studio', 'android', 'builds')).toBe('/mobile-apps/venue-studio/android/builds');
    expect(APP_OF_SLUG['venue-studio']).toBe('VENUE');
    expect(SLUG_OF_APP.VENUE).toBe('venue-studio');
    expect(sectionsOf('overview')).toEqual([]);
    expect(sectionsOf('installs')).toEqual([]);
    expect(appPath('venue-studio', 'installs')).toBe('/mobile-apps/venue-studio/installs');
    expect(sectionsOf('android')).toContain('testing');
  });

  it('of App Builds still open, with whatever they filtered by', async () => {
    mount('/old?env=staging');
    await waitFor(() => expect(where()).toBe('/mobile-apps/duncit/android/builds?env=staging'));
  });
});

describe('which environment’s values are edited', () => {
  it('says so, and links to the other environment’s own console', () => {
    const { unmount } = renderWithProviders(<EnvironmentSwitch current="PRODUCTION" otherUrl="https://staging.tech.example.test" />);
    expect(screen.getByText('Editing Production values')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Open Staging values/ })).toHaveAttribute('href', 'https://staging.tech.example.test');
    unmount();
    renderWithProviders(<EnvironmentSwitch current="STAGING" otherUrl="https://tech.example.test" />);
    expect(screen.getByText('Editing Staging values')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Open Production values/ })).toBeInTheDocument();
  });

  it('is read from the server this console talks to', () => {
    renderWithProviders(<EnvironmentSwitch />);
    expect(screen.getByTestId('environment-switch')).toHaveTextContent('Editing');
  });
});
