import { Linking, Platform } from 'react-native';
import * as SecureStore from 'expo-secure-store';
import { act, fireEvent, screen, waitFor } from '@testing-library/react-native';

import * as docs from '@/graphql/crmAppSettings';
import { gqlRequest } from '@/services/graphql.client';
import { useAppearanceStore } from '@/stores/appearance.store';
import { renderWithTheme } from '@/test-utils';
import { AppearanceCard } from '../appearance/AppearanceCard';
import { AppUpdateCard } from '../settings/AppUpdateCard';
import { BuildChannelsCard } from '../settings/BuildChannelsCard';

/** Settings: light or dark, the newest build, and the Slack channels builds are announced on. */
jest.mock('@/services/graphql.client', () => ({ gqlRequest: jest.fn() }));
jest.mock('expo-constants', () => ({
  __esModule: true,
  default: { expoConfig: { version: '1.0.0' }, platform: { ios: { buildNumber: '5000' } } },
}));

const request = gqlRequest as jest.Mock;
const WAIT = { timeout: 3000 };

beforeEach(() => {
  jest.clearAllMocks();
  jest.spyOn(Linking, 'openURL').mockResolvedValue(true);
});

describe('Appearance', () => {
  const store = (SecureStore as unknown as { __store: Map<string, string> }).__store;

  it('opens on Dark until a mode is picked, keeps the pick, and can follow the phone', async () => {
    useAppearanceStore.setState({ mode: null });
    renderWithTheme(<AppearanceCard />);
    expect(screen.getByTestId('appearance-dark')).toBeChecked();
    await act(async () => fireEvent.press(screen.getByTestId('appearance-light')));
    expect(useAppearanceStore.getState().mode).toBe('light');
    expect(screen.getByTestId('appearance-light')).toBeChecked();
    expect(store.get('duncit_crm_color_mode')).toBe('light');
    await act(async () => fireEvent.press(screen.getByTestId('appearance-system')));
    expect(useAppearanceStore.getState().mode).toBe('system');
    expect(store.get('duncit_crm_color_mode')).toBe('system');
  });

  it('offers the nine colour themes, Violet first, and keeps the one picked', async () => {
    useAppearanceStore.setState({ colorTheme: null });
    renderWithTheme(<AppearanceCard />);
    expect(screen.getByText('Colour theme')).toBeOnTheScreen();
    expect(screen.getByTestId('appearance-theme-violet').props['aria-checked']).toBe(true);
    for (const name of ['Violet', 'Duncit Red', 'Ocean', 'Berry'])
      expect(screen.getByText(name)).toBeOnTheScreen();
    await act(async () => fireEvent.press(screen.getByTestId('appearance-theme-ocean')));
    expect(useAppearanceStore.getState().colorTheme).toBe('ocean');
    expect(screen.getByTestId('appearance-theme-ocean').props['aria-checked']).toBe(true);
    expect(store.get('duncit_crm_color_theme')).toBe('ocean');
  });
});

describe('App version', () => {
  const build = (over: Record<string, unknown> = {}) => ({
    version: '1.0.0',
    build_number: '5120',
    created_at: '2026-11-30T08:30:00.000Z',
    artifacts: [
      { kind: 'APK', url: 'https://builds.duncit.com/app.apk', size_mb: 48.25 },
      { kind: 'AAB', url: 'https://builds.duncit.com/app.aab', size_mb: 60 },
    ],
    ...over,
  });
  // The test run talks to the staging server, so its builds are the staging ones.
  const serve = (over: Record<string, unknown>) =>
    request.mockResolvedValue({
      crmAppDownload: {
        production: null,
        staging: null,
        ios_production: null,
        ios_staging: null,
        ...over,
      },
    });
  const os = Platform.OS;
  const setOs = (value: 'android' | 'ios') => {
    Platform.OS = value;
  };
  beforeEach(() => setOs('android'));
  afterEach(() => {
    setOs(os as 'android' | 'ios');
    jest.restoreAllMocks();
  });

  it('says a newer version exists and opens its download', async () => {
    serve({ staging: build({ version: '99.0.0' }) });
    renderWithTheme(<AppUpdateCard />);
    expect(await screen.findByTestId('app-update-newer', {}, WAIT)).toBeOnTheScreen();
    expect(screen.getByTestId('app-update-installed')).toHaveTextContent(
      'Installed: version 1.0.0',
    );
    expect(screen.getByTestId('app-update-latest')).toHaveTextContent(
      'Version 99.0.0 · Build 5120 · 48.3 MB',
    );
    await act(async () => fireEvent.press(screen.getByTestId('app-update-download')));
    expect(Linking.openURL).toHaveBeenCalledWith('https://builds.duncit.com/app.apk');
    (Linking.openURL as jest.Mock).mockRejectedValueOnce(new Error('no browser'));
    await act(async () => fireEvent.press(screen.getByTestId('app-update-download')));
    expect(screen.getByTestId('app-update-failed')).toBeOnTheScreen();
  });

  it('offers the newest build without calling it newer when the two cannot be told apart', async () => {
    serve({ staging: build({ build_number: null }) });
    renderWithTheme(<AppUpdateCard />);
    expect(await screen.findByTestId('app-update-download', {}, WAIT)).toBeOnTheScreen();
    expect(screen.queryByTestId('app-update-newer')).toBeNull();
    expect(screen.queryByTestId('app-update-current')).toBeNull();
  });

  it('says the app is up to date, with nothing to download', async () => {
    serve({
      staging: build({ version: '0.0.1', build_number: null, created_at: null, artifacts: [] }),
    });
    renderWithTheme(<AppUpdateCard />);
    expect(await screen.findByTestId('app-update-current', {}, WAIT)).toBeOnTheScreen();
    expect(screen.getByTestId('app-update-latest')).toHaveTextContent('Version 0.0.1');
    expect(screen.queryByTestId('app-update-download')).toBeNull();
  });

  it('sends an iPhone to TestFlight instead of a file it cannot install', async () => {
    setOs('ios');
    serve({
      ios_staging: build({
        version: '99.0.0',
        artifacts: [{ kind: 'IPA', url: 'https://builds.duncit.com/app.ipa', size_mb: 70 }],
      }),
    });
    renderWithTheme(<AppUpdateCard />);
    expect(await screen.findByTestId('app-update-ios', {}, WAIT)).toHaveTextContent(/TestFlight/);
    expect(screen.queryByTestId('app-update-download')).toBeNull();
  });

  it('says when nothing has been built, and when the builds could not be read', async () => {
    serve({});
    renderWithTheme(<AppUpdateCard />);
    expect(await screen.findByTestId('app-update-none', {}, WAIT)).toBeOnTheScreen();
    screen.unmount();
    request.mockRejectedValueOnce(new Error('offline'));
    renderWithTheme(<AppUpdateCard />);
    expect(
      await screen.findByText('The app download could not be loaded.', {}, WAIT),
    ).toBeOnTheScreen();
    serve({ staging: build() });
    fireEvent.press(screen.getByTestId('state-retry'));
    expect(await screen.findByTestId('app-update-latest', {}, WAIT)).toBeOnTheScreen();
  });
});

describe('Build announcements on Slack', () => {
  const CHANNELS = [
    { id: 'C-CRM', name: 'crm-app', is_private: false, is_member: true },
    { id: 'C-QA', name: 'crm-qa', is_private: true, is_member: false },
  ];
  const settings = (over: Record<string, unknown> = {}) => ({
    slack_configured: true,
    production_channel: 'C-CRM',
    staging_channel: null,
    channels: CHANNELS,
    channels_error: null,
    ...over,
  });
  let save: jest.Mock;
  const serve = (read: () => unknown) =>
    request.mockImplementation(async (doc: unknown, vars: unknown) => {
      if (doc === docs.CrmAppBuildChannelsDocument) return { crmAppBuildSettings: read() };
      if (doc === docs.CrmAppUpdateBuildChannelsDocument)
        return { updateCrmAppBuildSettings: await save(vars) };
      throw new Error('unexpected request');
    });
  beforeEach(() => {
    save = jest.fn(async () => settings({ staging_channel: 'C-QA' }));
  });
  const open = async () => {
    renderWithTheme(<BuildChannelsCard />);
    await screen.findByTestId('crm-app-channels-form', {}, WAIT);
  };

  it('shows the stored channels, warns about one the bot is not in, and saves', async () => {
    serve(() => settings());
    await open();
    expect(screen.getByText('#crm-app')).toBeOnTheScreen();
    expect(screen.queryByTestId('crm-channel-staging_channel-not-member')).toBeNull();
    fireEvent.press(screen.getByTestId('crm-channel-staging_channel'));
    expect(screen.getByText('crm-qa (private)')).toBeOnTheScreen();
    fireEvent.press(screen.getByTestId('crm-channel-staging_channel-C-QA'));
    expect(screen.getByTestId('crm-channel-staging_channel-not-member')).toHaveTextContent(
      /not in #crm-qa yet/,
    );
    fireEvent.press(screen.getByTestId('crm-channels-save'));
    expect(await screen.findByText('Channels saved', {}, WAIT)).toBeOnTheScreen();
    expect(save).toHaveBeenCalledWith({
      input: { production_channel: 'C-CRM', staging_channel: 'C-QA' },
    });
    // The form holds what the server stored, and nothing was read again.
    expect(screen.getByTestId('crm-channel-staging_channel-not-member')).toBeOnTheScreen();
    expect(request.mock.calls.filter(([d]) => d === docs.CrmAppBuildChannelsDocument)).toHaveLength(
      1,
    );
  });

  it('clears a channel', async () => {
    save.mockResolvedValueOnce(settings({ production_channel: null }));
    serve(() => settings());
    await open();
    fireEvent.press(screen.getByTestId('crm-channel-production_channel'));
    fireEvent.press(screen.getByTestId('crm-channel-production_channel-none'));
    fireEvent.press(screen.getByTestId('crm-channels-save'));
    await waitFor(() =>
      expect(save).toHaveBeenCalledWith({ input: { production_channel: '', staging_channel: '' } }),
    );
    await screen.findByText('Channels saved', {}, WAIT);
  });

  it('refuses a stored channel the bot can no longer see', async () => {
    serve(() => settings({ production_channel: 'C-GONE' }));
    await open();
    fireEvent.press(screen.getByTestId('crm-channels-save'));
    expect(await screen.findByText('Pick a channel from the list.', {}, WAIT)).toBeOnTheScreen();
    expect(save).not.toHaveBeenCalled();
  });

  it('says why the channels could not be saved', async () => {
    save.mockRejectedValueOnce(new Error('Pick a channel the Duncit Slack bot can see.'));
    serve(() => settings());
    await open();
    fireEvent.press(screen.getByTestId('crm-channels-save'));
    expect(await screen.findByTestId('build-channels-result', {}, WAIT)).toHaveTextContent(
      'Pick a channel the Duncit Slack bot can see.',
    );
  });

  it('offers no channels until Slack is connected', async () => {
    serve(() => settings({ slack_configured: false, channels: [] }));
    renderWithTheme(<BuildChannelsCard />);
    expect(await screen.findByTestId('build-channels-not-connected', {}, WAIT)).toBeOnTheScreen();
    expect(screen.queryByTestId('crm-app-channels-form')).toBeNull();
  });

  it('says why Slack’s channels could not be read', async () => {
    serve(() => settings({ channels: [], channels_error: 'invalid_auth' }));
    renderWithTheme(<BuildChannelsCard />);
    expect(await screen.findByTestId('build-channels-failed', {}, WAIT)).toHaveTextContent(
      /invalid_auth/,
    );
  });

  it('says when the settings could not be loaded, and tries again', async () => {
    serve(() => {
      throw new Error('Access Denied');
    });
    renderWithTheme(<BuildChannelsCard />);
    expect(
      await screen.findByText('The settings could not be loaded.', {}, WAIT),
    ).toBeOnTheScreen();
    serve(() => settings());
    fireEvent.press(screen.getByTestId('state-retry'));
    expect(await screen.findByTestId('crm-app-channels-form', {}, WAIT)).toBeOnTheScreen();
  });
});
