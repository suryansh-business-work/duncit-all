/**
 * Health & validation, the event-channel panel, and the workspace that holds
 * every tab — which tab the URL picks, and which tabs a portal leaves out.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { notifyError, notifySuccess } from '@duncit/dialogs';

import HealthPanel, { channelState } from '../src/health/HealthPanel';
import ChannelsPanel from '../src/channels/ChannelsPanel';
import { OnboardingIntegrationsWorkspace, WORKSPACE_TABS } from '../src';
import {
  ONBOARDING_API_CATALOGUE,
  ONBOARDING_CHANNEL_SETTINGS,
  ONBOARDING_INTEGRATION_HEALTH,
  RUN_ONBOARDING_SAFE_TESTS,
  SAVE_ONBOARDING_CHANNEL_SETTINGS,
  VALIDATE_ONBOARDING_INTEGRATION,
} from '../src/queries';
import { answerLazy, answerQuery, mutationOf, mutationOptions, resetApollo } from './hooks-mock';
import { catalogue, channels, health } from './fixtures';
import { en, renderWithProviders } from './testkit';

vi.mock('@apollo/client/react', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@apollo/client/react')>()),
  ...(await import('./hooks-mock')).hooks,
}));
vi.mock('@duncit/table', async () => (await import('./module-mocks')).tableModule);
vi.mock('@duncit/dialogs', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@duncit/dialogs')>()),
  notifyError: vi.fn(),
  notifySuccess: vi.fn(),
}));
vi.mock('@duncit/logs', () => ({ createLogger: () => ({ error: vi.fn(), warn: vi.fn(), info: vi.fn(), debug: vi.fn() }) }));

const ns = 'onboardingIntegrations.health';

beforeEach(() => {
  resetApollo();
  vi.mocked(notifyError).mockClear();
  vi.mocked(notifySuccess).mockClear();
});

describe('channelState', () => {
  it('reads off before healthy, then healthy or needs attention', () => {
    expect(channelState({ enabled: false, healthy: true })).toEqual({ status: 'off', tone: 'default' });
    expect(channelState({ enabled: true, healthy: true })).toEqual({ status: 'healthy', tone: 'success' });
    expect(channelState({ enabled: true, healthy: false })).toEqual({ status: 'unhealthy', tone: 'error' });
  });
});

describe('HealthPanel', () => {
  it('shows each channel, the delivery backlog and the connected OpenWA numbers', () => {
    answerQuery(ONBOARDING_INTEGRATION_HEALTH, { data: { onboardingIntegrationHealth: health() } });
    renderWithProviders(<HealthPanel />);
    const rows = within(screen.getByTestId('health-rows'));
    expect(rows.getByText(en(`${ns}.healthy`))).toBeInTheDocument();
    expect(rows.getByText(en(`${ns}.unhealthy`))).toBeInTheDocument();
    expect(rows.getByText(en(`${ns}.off`))).toBeInTheDocument();
    expect(screen.getByText(en(`${ns}.backlog`, { pending: 1, failed: 2, dead: 3 }))).toBeInTheDocument();
    expect(screen.getByText(en(`${ns}.connected`, { numbers: 'acc-main' }))).toBeInTheDocument();
    expect(screen.getByText(en(`${ns}.validationEmpty`))).toBeInTheDocument();
  });

  it('says when no OpenWA number is connected', () => {
    answerQuery(ONBOARDING_INTEGRATION_HEALTH, { data: { onboardingIntegrationHealth: health({ openwa_connected_accounts: [] }) } });
    renderWithProviders(<HealthPanel />);
    expect(screen.getByText(en(`${ns}.noneConnected`))).toBeInTheDocument();
  });

  it('runs validation and lists each check with its outcome and detail', async () => {
    answerQuery(ONBOARDING_INTEGRATION_HEALTH, { data: { onboardingIntegrationHealth: health() } });
    answerLazy(VALIDATE_ONBOARDING_INTEGRATION, {
      data: {
        validateOnboardingIntegration: [
          { key: 'openwa_account', status: 'FAIL', message: 'No number picked', detail: 'Pick one in Event channels' },
          { key: 'availability', status: 'PASS', message: '12 free slots', detail: '' },
        ],
      },
    });
    renderWithProviders(<HealthPanel />);
    fireEvent.click(screen.getByTestId('run-validation'));
    const rows = within(await screen.findByTestId('validation-rows'));
    await waitFor(() => expect(rows.getByText(`${en(`${ns}.checks.openwa_account`)} · No number picked`)).toBeInTheDocument());
    expect(rows.getByText('Pick one in Event channels')).toBeInTheDocument();
    expect(rows.getByText(en(`${ns}.statuses.FAIL`))).toBeInTheDocument();
    expect(rows.getByText(en(`${ns}.statuses.PASS`))).toBeInTheDocument();
    expect(screen.queryByText(en(`${ns}.validationEmpty`))).toBeNull();
  });

  it('shows why validation could not run', async () => {
    answerQuery(ONBOARDING_INTEGRATION_HEALTH, { data: { onboardingIntegrationHealth: health() } });
    answerLazy(VALIDATE_ONBOARDING_INTEGRATION, { error: new Error('Access Denied') });
    renderWithProviders(<HealthPanel />);
    fireEvent.click(screen.getByTestId('run-validation'));
    expect(await screen.findByText('Access Denied')).toBeInTheDocument();
  });

  it('says it is checking while validation runs', async () => {
    answerQuery(ONBOARDING_INTEGRATION_HEALTH, { data: { onboardingIntegrationHealth: health() } });
    answerLazy(VALIDATE_ONBOARDING_INTEGRATION, { loading: true });
    renderWithProviders(<HealthPanel />);
    fireEvent.click(screen.getByTestId('run-validation'));
    await waitFor(() => expect(screen.getByTestId('run-validation')).toHaveTextContent(en(`${ns}.validating`)));
    expect(screen.queryByText(en(`${ns}.validationEmpty`))).toBeNull();
  });

  it('runs the safe API tests and lists each endpoint, passed or failed', async () => {
    answerQuery(ONBOARDING_INTEGRATION_HEALTH, { data: { onboardingIntegrationHealth: health() } });
    mutationOf(RUN_ONBOARDING_SAFE_TESTS)
      .mockResolvedValueOnce({
        data: {
          runOnboardingSafeTests: [
            { endpoint_id: 'types', ok: true, duration_ms: 9, correlation_id: 'c1', response: '', error: '' },
            { endpoint_id: 'slots', ok: false, duration_ms: 4, correlation_id: 'c2', response: '', error: 'No availability' },
          ],
        },
      })
      .mockResolvedValueOnce({ data: undefined })
      .mockRejectedValueOnce(new Error('Access Denied'))
      .mockRejectedValueOnce({});
    renderWithProviders(<HealthPanel />);
    fireEvent.click(screen.getByTestId('run-safe-tests'));
    const rows = within(await screen.findByTestId('safe-test-rows'));
    expect(rows.getByText(`types · ${en('onboardingIntegrations.api.ok', { ms: 9 })}`)).toBeInTheDocument();
    expect(rows.getByText(`slots · ${en('onboardingIntegrations.api.failed', { ms: 4 })}`)).toBeInTheDocument();
    expect(rows.getByText('No availability')).toBeInTheDocument();

    fireEvent.click(screen.getByTestId('run-safe-tests'));
    await waitFor(() => expect(within(screen.getByTestId('safe-test-rows')).queryAllByRole('listitem')).toHaveLength(0));
    fireEvent.click(screen.getByTestId('run-safe-tests'));
    await waitFor(() => expect(notifyError).toHaveBeenCalledWith('Access Denied'));
    fireEvent.click(screen.getByTestId('run-safe-tests'));
    await waitFor(() => expect(notifyError).toHaveBeenCalledWith(en('onboardingIntegrations.saveFailed')));
  });

  it('draws no card while the health is loading', () => {
    answerQuery(ONBOARDING_INTEGRATION_HEALTH, { loading: true });
    renderWithProviders(<HealthPanel />);
    expect(screen.queryByTestId('health-rows')).toBeNull();
    expect(screen.queryByTestId('run-validation')).toBeNull();
  });

  it('shows the error the health query failed with', () => {
    answerQuery(ONBOARDING_INTEGRATION_HEALTH, { error: new Error('Network down') });
    renderWithProviders(<HealthPanel />);
    expect(screen.getByTestId('query-guard-error')).toHaveTextContent('Network down');
  });
});

describe('ChannelsPanel', () => {
  it('offers the connected numbers and saves the mapping, refetching the settings', async () => {
    answerQuery(ONBOARDING_CHANNEL_SETTINGS, { data: { onboardingChannelSettings: channels({ openwa_account: 'acc-main' }) } });
    answerQuery(ONBOARDING_INTEGRATION_HEALTH, { data: { onboardingIntegrationHealth: health() } });
    renderWithProviders(<ChannelsPanel />);
    fireEvent.click(screen.getByTestId('openwa-onboarding.meeting.booked'));
    fireEvent.click(screen.getByTestId('channel-map-save'));
    await waitFor(() => expect(notifySuccess).toHaveBeenCalledWith(en('onboardingIntegrations.saved')));
    expect(mutationOf(SAVE_ONBOARDING_CHANNEL_SETTINGS).mock.calls[0][0]?.variables).toEqual({
      input: {
        openwa_account: 'acc-main',
        events: [
          { event: 'onboarding.email.verification', openwa: false, openwa_text: '' },
          { event: 'onboarding.meeting.booked', openwa: true, openwa_text: 'Hi {{name}}' },
        ],
      },
    });
    expect(mutationOptions.get(SAVE_ONBOARDING_CHANNEL_SETTINGS)).toEqual({ refetchQueries: [{ query: ONBOARDING_CHANNEL_SETTINGS }] });
  });

  it('warns that no number is connected while the health answer is missing, and draws nothing while loading', () => {
    answerQuery(ONBOARDING_CHANNEL_SETTINGS, { data: { onboardingChannelSettings: channels() } });
    const ready = renderWithProviders(<ChannelsPanel />);
    expect(screen.getByText(en('onboardingIntegrations.channels.noAccounts'))).toBeInTheDocument();
    ready.unmount();
    answerQuery(ONBOARDING_CHANNEL_SETTINGS, { loading: true });
    renderWithProviders(<ChannelsPanel />);
    expect(screen.queryByTestId('channel-map-form')).toBeNull();
  });

  it('says why a save was refused', async () => {
    answerQuery(ONBOARDING_CHANNEL_SETTINGS, { data: { onboardingChannelSettings: channels({ openwa_account: 'acc-main' }) } });
    mutationOf(SAVE_ONBOARDING_CHANNEL_SETTINGS).mockRejectedValueOnce(new Error('Access Denied')).mockRejectedValueOnce({});
    renderWithProviders(<ChannelsPanel />);
    fireEvent.click(screen.getByTestId('openwa-onboarding.meeting.booked'));
    fireEvent.click(screen.getByTestId('channel-map-save'));
    await waitFor(() => expect(notifyError).toHaveBeenCalledWith('Access Denied'));
    fireEvent.click(screen.getByTestId('channel-map-save'));
    await waitFor(() => expect(notifyError).toHaveBeenCalledWith(en('onboardingIntegrations.saveFailed')));
  });
});

describe('OnboardingIntegrationsWorkspace', () => {
  const answerAll = () => {
    answerQuery(ONBOARDING_API_CATALOGUE, { data: { onboardingApiCatalogue: catalogue() } });
    answerQuery(ONBOARDING_INTEGRATION_HEALTH, { data: { onboardingIntegrationHealth: health() } });
    answerQuery(ONBOARDING_CHANNEL_SETTINGS, { data: { onboardingChannelSettings: channels() } });
  };

  it('opens on the API tab with every tab listed', () => {
    answerAll();
    renderWithProviders(<OnboardingIntegrationsWorkspace title="APIs & Integrations" subtitle="One engine" />);
    expect(screen.getByRole('heading', { level: 1, name: 'APIs & Integrations' })).toBeInTheDocument();
    expect(screen.getAllByRole('tab').map((tab) => tab.textContent)).toEqual(WORKSPACE_TABS.map((tab) => en(`onboardingIntegrations.tabs.${tab}`)));
    expect(screen.getByRole('tabpanel')).toContainElement(screen.getByTestId('endpoint-types'));
  });

  it('opens the tab the URL names, and switches tab on click', async () => {
    answerAll();
    renderWithProviders(<OnboardingIntegrationsWorkspace title="t" subtitle="s" />, ['/?selectedtab=health']);
    expect(screen.getByTestId('health-rows')).toBeInTheDocument();
    fireEvent.click(screen.getByTestId('oi-tab-channels'));
    expect(await screen.findByTestId('channel-map-form')).toBeInTheDocument();
  });

  it('leaves out the tabs a portal does not offer, even when the URL names one', () => {
    answerAll();
    renderWithProviders(<OnboardingIntegrationsWorkspace title="Onboarding API" subtitle="s" tabs={['api', 'health']} />, ['/?selectedtab=channels']);
    expect(screen.queryByTestId('oi-tab-channels')).toBeNull();
    expect(screen.getByTestId('endpoint-types')).toBeInTheDocument();
  });

  it('keeps a crash inside its panel, with the page and tabs still up', () => {
    answerQuery(ONBOARDING_API_CATALOGUE, { data: { onboardingApiCatalogue: { endpoints: null } } });
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    renderWithProviders(<OnboardingIntegrationsWorkspace title="APIs & Integrations" subtitle="s" />);
    expect(screen.getByRole('heading', { level: 1, name: 'APIs & Integrations' })).toBeInTheDocument();
    expect(screen.getAllByRole('tab')).toHaveLength(WORKSPACE_TABS.length);
    expect(screen.getByRole('tabpanel')).toHaveTextContent(/.+/);
    expect(screen.queryByTestId('endpoint-types')).toBeNull();
  });
});
