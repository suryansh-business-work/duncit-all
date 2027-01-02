/**
 * @vitest-environment jsdom
 *
 * The Slack alerts card: what Support and Finance managers use to decide which
 * channel each event lands in. What matters is that a save sends exactly the
 * events that changed, that a test only goes to a SAVED channel, and that every
 * reason a post would fail (no token, bot not in the channel, channel gone) is
 * said before anyone waits for an alert that never comes.
 */
import { useEffect, type ReactNode } from 'react';
import { useForm } from 'react-hook-form';
import { MockedProvider } from '@apollo/client/testing/react';
import type { MockedResponse } from '@apollo/client/testing';
import { LocaleProvider } from '@duncit/app-settings';
import { act, fireEvent, render, renderHook, screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import type { SlackAlertEvent, SlackAlertSettings } from '../src';
import { SlackAlertRouteCard } from '../src/mui/SlackAlertRouteCard';
import { SlackAlertEventRow } from '../src/mui/SlackAlertEventRow';
import { SEND_SLACK_ALERT_TEST, SLACK_ALERT_SETTINGS, UPDATE_SLACK_ALERT_ROUTES } from '../src/mui/queries';
import { useSlackAlertRoutes, type SlackAlertFormValues } from '../src/mui/useSlackAlertRoutes';
import { SLACK_ALERTS_FALLBACK_FLAT, useTranslation } from '../src/mui/useTranslation';

const EVENTS: SlackAlertEvent[] = ['SUPPORT_SOS', 'SUPPORT_TICKET'];

const channel = (id: string, name: string, is_private = false, is_member = true) => ({
  __typename: 'SlackChannel',
  id,
  name,
  is_private,
  is_member,
});

const settings = (over: Partial<SlackAlertSettings> = {}) => ({
  __typename: 'SlackAlertSettings',
  portal: 'SUPPORT',
  slack_configured: true,
  error: '',
  channels: [channel('C0SUPPORT1', 'support'), channel('C0MONEY001', 'money', true, false)],
  routes: [
    { __typename: 'SlackAlertRoute', event: 'SUPPORT_SOS', channel_id: 'C0SUPPORT1', channel_name: 'support', updated_at: null },
  ],
  ...over,
});

const settingsMock = (over: Partial<SlackAlertSettings> = {}): MockedResponse => ({
  request: { query: SLACK_ALERT_SETTINGS, variables: { portal: 'SUPPORT' } },
  result: { data: { slackAlertSettings: settings(over) } },
});

const mount = (ui: ReactNode, mocks: MockedResponse[]) =>
  render(
    <MockedProvider mockLinkDefaultOptions={{ delay: 0 }} mocks={mocks}>
      {ui}
    </MockedProvider>
  );

const pick = (index: number, option: string) => {
  fireEvent.mouseDown(screen.getAllByRole('combobox')[index]);
  fireEvent.click(within(screen.getByRole('listbox')).getByRole('option', { name: option }));
};

describe('SlackAlertRouteCard', () => {
  it('lists each event with what triggers it, and shows progress until the settings load', async () => {
    mount(<SlackAlertRouteCard portal="SUPPORT" events={EVENTS} />, [settingsMock()]);

    expect(screen.getByRole('progressbar')).toBeInTheDocument();
    expect(await screen.findByText('SOS Alerts')).toBeInTheDocument();
    expect(screen.getByText('A member raises an SOS during a pod.')).toBeInTheDocument();
    expect(screen.getByText('Tickets')).toBeInTheDocument();
    // Tickets has no channel: it reads Off, not an empty box.
    expect(screen.getAllByRole('combobox')[1]).toHaveTextContent('Off (not posted)');
    expect(screen.getAllByRole('combobox')[0]).toHaveTextContent('#support');
    expect(screen.queryByRole('progressbar')).not.toBeInTheDocument();
    // Nothing changed yet, so there is nothing to save.
    expect(screen.getByRole('button', { name: 'Save' })).toBeDisabled();
  });

  it('shows every Support event when no subset is given, under a custom title', async () => {
    mount(<SlackAlertRouteCard portal="SUPPORT" title="Where SOS goes" />, [settingsMock()]);

    expect(await screen.findByText('Reported Problems')).toBeInTheDocument();
    expect(screen.getAllByRole('combobox')).toHaveLength(6);
    expect(screen.getByRole('heading', { name: 'Where SOS goes' })).toBeInTheDocument();
  });

  it('saves only the event that changed and confirms it', async () => {
    const update: MockedResponse = {
      request: {
        query: UPDATE_SLACK_ALERT_ROUTES,
        variables: { portal: 'SUPPORT', routes: [{ event: 'SUPPORT_TICKET', channel_id: 'C0MONEY001' }] },
      },
      result: { data: { updateSlackAlertRoutes: settings() } },
    };
    mount(<SlackAlertRouteCard portal="SUPPORT" events={EVENTS} />, [settingsMock(), update]);
    await screen.findByText('Tickets');

    pick(1, '#money Private');
    // The bot is not in #money: said now, not after the first alert fails.
    expect(screen.getByText(/The Duncit bot is not in this channel yet/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));

    expect(await screen.findByText('Saving…')).toBeInTheDocument();
    expect(await screen.findByText('Slack alerts saved.')).toBeInTheDocument();
  });

  it('shows the server refusal when a save fails, without claiming it saved', async () => {
    const update: MockedResponse = {
      request: {
        query: UPDATE_SLACK_ALERT_ROUTES,
        variables: { portal: 'SUPPORT', routes: [{ event: 'SUPPORT_SOS', channel_id: '' }] },
      },
      error: new Error('Pick a channel the Duncit Slack bot can see.'),
    };
    mount(<SlackAlertRouteCard portal="SUPPORT" events={EVENTS} />, [settingsMock(), update]);
    await screen.findByText('Tickets');

    pick(0, 'Off (not posted)');
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));

    expect(await screen.findByText('Pick a channel the Duncit Slack bot can see.')).toBeInTheDocument();
    expect(screen.queryByText('Slack alerts saved.')).not.toBeInTheDocument();
  });

  it('sends a test only to a saved channel, and says where it went', async () => {
    const test: MockedResponse = {
      request: { query: SEND_SLACK_ALERT_TEST, variables: { portal: 'SUPPORT', event: 'SUPPORT_SOS' } },
      result: { data: { sendSlackAlertTest: { __typename: 'SlackSendResult', ok: true, channel: 'C0SUPPORT1', ts: '1.2' } } },
    };
    mount(<SlackAlertRouteCard portal="SUPPORT" events={EVENTS} />, [settingsMock(), test]);
    await screen.findByText('Tickets');

    // Tickets has no saved channel: a test would have nowhere to go.
    expect(screen.getByRole('button', { name: 'Send test: Tickets' })).toBeDisabled();
    fireEvent.click(screen.getByRole('button', { name: 'Send test: SOS Alerts' }));

    expect(await screen.findByText('A test alert was posted to #support.')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /close/i }));
    // Still written while it fades out, not a bare close button.
    expect(screen.getByText('A test alert was posted to #support.')).toBeInTheDocument();
    await waitFor(() => expect(screen.queryByText('A test alert was posted to #support.')).not.toBeInTheDocument());
  });

  it('does not test an unsaved pick, and reports a test Slack refused', async () => {
    const refused: MockedResponse = {
      request: { query: SEND_SLACK_ALERT_TEST, variables: { portal: 'SUPPORT', event: 'SUPPORT_SOS' } },
      error: new Error('not_in_channel'),
    };
    mount(<SlackAlertRouteCard portal="SUPPORT" events={EVENTS} />, [settingsMock(), refused]);
    await screen.findByText('Tickets');

    fireEvent.click(screen.getByRole('button', { name: 'Send test: SOS Alerts' }));
    expect(await screen.findByText('not_in_channel')).toBeInTheDocument();

    pick(0, '#money Private');
    expect(screen.getByRole('button', { name: 'Send test: SOS Alerts' })).toBeDisabled();
  });

  it('says nothing was posted when the test came back not ok', async () => {
    const notOk: MockedResponse = {
      request: { query: SEND_SLACK_ALERT_TEST, variables: { portal: 'SUPPORT', event: 'SUPPORT_SOS' } },
      result: { data: { sendSlackAlertTest: { __typename: 'SlackSendResult', ok: false, channel: '', ts: '' } } },
      delay: 20,
    };
    mount(<SlackAlertRouteCard portal="SUPPORT" events={EVENTS} />, [settingsMock(), notOk]);
    await screen.findByText('Tickets');

    fireEvent.click(screen.getByRole('button', { name: 'Send test: SOS Alerts' }));
    expect(await screen.findAllByText('Sending…')).toHaveLength(2);
    await waitFor(() => expect(screen.queryByText('Sending…')).not.toBeInTheDocument());
    expect(screen.queryByText(/A test alert was posted/)).not.toBeInTheDocument();
  });

  it('warns when Slack is not connected, unreachable, or a saved channel is gone', async () => {
    mount(<SlackAlertRouteCard portal="SUPPORT" events={EVENTS} />, [
      settingsMock({
        slack_configured: false,
        error: 'invalid_auth',
        channels: [],
        routes: [{ event: 'SUPPORT_SOS', channel_id: 'C0GONE0001', channel_name: 'old-desk' }],
      }),
    ]);

    expect(await screen.findByText(/Slack is not connected yet/)).toBeInTheDocument();
    expect(screen.getByText('Slack could not be reached: invalid_auth')).toBeInTheDocument();
    expect(screen.getByText('The bot can no longer see this channel')).toBeInTheDocument();
  });

  it('lets a reader see the settings but not change them', async () => {
    mount(<SlackAlertRouteCard portal="SUPPORT" events={EVENTS} canEdit={false} />, [settingsMock()]);

    expect(await screen.findByText(/Only a manager can change them/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Save' })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Send test: SOS Alerts' })).toBeDisabled();
    expect(screen.getAllByRole('combobox')[0]).toHaveAttribute('aria-disabled', 'true');
  });

  it('shows why the settings could not load', async () => {
    mount(<SlackAlertRouteCard portal="SUPPORT" events={EVENTS} />, [
      { request: { query: SLACK_ALERT_SETTINGS, variables: { portal: 'SUPPORT' } }, error: new Error('Not allowed') },
    ]);

    expect(await screen.findByText('Not allowed')).toBeInTheDocument();
    expect(screen.queryByRole('combobox')).not.toBeInTheDocument();
  });
});

describe('useSlackAlertRoutes', () => {
  const wrapper =
    (mocks: MockedResponse[]) =>
    ({ children }: Readonly<{ children: ReactNode }>) => (
      <MockedProvider mockLinkDefaultOptions={{ delay: 0 }} mocks={mocks}>
        {children}
      </MockedProvider>
    );

  it('rejects a channel the bot never listed, before asking the server', async () => {
    const { result } = renderHook(() => useSlackAlertRoutes('SUPPORT', EVENTS), {
      wrapper: wrapper([settingsMock()]),
    });
    await waitFor(() => expect(result.current.settings).toBeDefined());

    act(() => result.current.form.setValue('SUPPORT_TICKET', 'C0NOTLISTED'));
    await act(async () => {
      await result.current.submit();
    });

    expect(result.current.form.getFieldState('SUPPORT_TICKET').error?.message).toBe('Pick a channel from the list.');
  });

  it('sends nothing when nothing changed', async () => {
    const { result } = renderHook(() => useSlackAlertRoutes('SUPPORT', EVENTS), {
      wrapper: wrapper([settingsMock()]),
    });
    await waitFor(() => expect(result.current.settings).toBeDefined());

    await act(async () => {
      await result.current.submit();
    });

    expect(result.current.saving).toBe(false);
    expect(result.current.notice).toBe('');
  });
});

describe('useTranslation', () => {
  it('answers from the package bundle with no provider mounted', () => {
    const { result } = renderHook(() => useTranslation());
    expect(result.current.has('slackAlerts.save')).toBe(true);
    expect(result.current.t('slackAlerts.save')).toBe(SLACK_ALERTS_FALLBACK_FLAT['slackAlerts.save']);
    expect(result.current.has('slackAlerts.noSuchKey')).toBe(false);
  });

  it('lets a provider translation win, and fills only the keys it lacks', () => {
    const providerWrapper = ({ children }: Readonly<{ children: ReactNode }>) => (
      <MockedProvider mockLinkDefaultOptions={{ delay: 0 }} mocks={[]}>
        <LocaleProvider fallback={{ 'slackAlerts.save': 'Sauvegarder' }}>{children}</LocaleProvider>
      </MockedProvider>
    );
    const { result } = renderHook(() => useTranslation(), { wrapper: providerWrapper });

    expect(result.current.t('slackAlerts.save')).toBe('Sauvegarder');
    expect(result.current.t('slackAlerts.saving')).toBe('Saving…');
  });
});

describe('useSlackAlertRoutes test send', () => {
  it('names the channel the server reported when this tab has not seen it saved yet', async () => {
    // Another manager saved Tickets to #money after this tab loaded.
    const test: MockedResponse = {
      request: { query: SEND_SLACK_ALERT_TEST, variables: { portal: 'SUPPORT', event: 'SUPPORT_TICKET' } },
      result: { data: { sendSlackAlertTest: { __typename: 'SlackSendResult', ok: true, channel: 'C0MONEY001', ts: '1.2' } } },
    };
    const { result } = renderHook(() => useSlackAlertRoutes('SUPPORT', EVENTS), {
      wrapper: ({ children }: Readonly<{ children: ReactNode }>) => (
        <MockedProvider mockLinkDefaultOptions={{ delay: 0 }} mocks={[settingsMock(), test]}>
          {children}
        </MockedProvider>
      ),
    });
    await waitFor(() => expect(result.current.settings).toBeDefined());

    await act(async () => {
      await result.current.test('SUPPORT_TICKET');
    });

    expect(result.current.notice).toBe('A test alert was posted to #C0MONEY001.');
  });
});

describe('SlackAlertEventRow', () => {
  function Harness() {
    const form = useForm<SlackAlertFormValues>({ defaultValues: { SUPPORT_TICKET: '' } });
    const { setError } = form;
    useEffect(() => {
      setError('SUPPORT_TICKET', { message: 'Pick a channel from the list.' });
    }, [setError]);
    return (
      <SlackAlertEventRow
        event="SUPPORT_TICKET"
        control={form.control}
        channels={[]}
        route={undefined}
        canEdit
        testing={false}
        onTest={() => undefined}
      />
    );
  }

  it('shows a field error under the channel picker it belongs to', async () => {
    render(<Harness />);
    expect(await screen.findByText('Pick a channel from the list.')).toBeInTheDocument();
    expect(screen.getByRole('combobox')).toHaveAttribute('aria-invalid', 'true');
  });
});
