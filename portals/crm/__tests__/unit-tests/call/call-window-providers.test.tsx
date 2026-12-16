import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import type { MockedResponse } from '@apollo/client/testing';
import { CallSessionProvider, useCallWindow, type CallLead } from '@/components/call-window';
import { CRM_CALL_SETUP, MY_ACTIVE_CRM_CALL, RECONCILE_CRM_CALL, START_CRM_PORTAL_CALL, type CallSetup } from '@/api/call.gql';
import { CRM_CALL_EVENT, getCallSocket } from '@/lib/callSocket';
import { clearToken, setToken } from '@/lib/session';
import { renderWithApollo } from '../helpers/renderWithApollo';
import type { FakeSocket } from './fakeSocket';
import { carrier, carrierSetup as setup, inAppOff } from './carrierFixtures';

const created = vi.hoisted(() => ({ sockets: [] as FakeSocket[] }));

vi.mock('socket.io-client', async () => {
  const { createFakeSocket } = await import('./fakeSocket');
  return {
    io: vi.fn((_origin: string, options: { auth?: { token?: string } }) => {
      const socket = createFakeSocket(options);
      created.sockets.push(socket);
      return socket;
    }),
  };
});
vi.mock('@wavesurfer/react', () => ({ useWavesurfer: () => ({ wavesurfer: null }) }));

const lead: CallLead = { to: '9812345678', entityType: 'CREATOR_LEAD', entityId: 'creator-1', displayName: 'Asha Rao', contactName: 'Asha Rao' };

const setupMock = (value: CallSetup): MockedResponse => ({ request: { query: CRM_CALL_SETUP }, result: { data: { crmCallSetup: value } }, maxUsageCount: 10 });
const startMock = (extra: Record<string, unknown>, result: Record<string, unknown> = {}): MockedResponse => ({
  request: {
    query: START_CRM_PORTAL_CALL,
    variables: { entity_type: 'CREATOR_LEAD', id: 'creator-1', contact_number: '9812345678', contact_name: 'Asha Rao', ...extra },
  },
  result: { data: { startCrmPortalCall: { ok: true, message: 'Calling', code: null, log_id: 'log-1', external_id: 'V1', ...result } } },
});
const reconcileMock: MockedResponse = {
  request: { query: RECONCILE_CRM_CALL, variables: { log_id: 'log-1' } },
  result: { data: { reconcileCrmCall: { ok: true, message: 'Synced', log_id: 'log-1', status: null } } },
  maxUsageCount: 20,
};

function Opener() {
  const calls = useCallWindow();
  return (
    <button type="button" onClick={() => calls?.openCall(lead)}>
      open
    </button>
  );
}

/** Mounts the call window's provider; `active` is the live call a reload finds (none by default). */
const mount = (mocks: MockedResponse[], active: Record<string, unknown> | null = null) =>
  renderWithApollo(
    <CallSessionProvider>
      <Opener />
    </CallSessionProvider>,
    [{ request: { query: MY_ACTIVE_CRM_CALL }, result: { data: { myActiveCrmCall: active } } }, inAppOff, reconcileMock, ...mocks]
  );

const open = (mocks: MockedResponse[]) => {
  mount(mocks);
  fireEvent.click(screen.getByRole('button', { name: 'open' }));
};

const startWhenReady = async () => {
  const start = await screen.findByRole('button', { name: 'Start Call' });
  await waitFor(() => expect(start).toBeEnabled());
  fireEvent.click(start);
};

beforeEach(() => setToken('fixture-agent'));
afterEach(() => {
  clearToken();
  getCallSocket();
  created.sockets.length = 0;
});

describe('call window — carriers', () => {
  it('lets the agent pick between two set-up carriers and calls through the one picked', async () => {
    open([setupMock(setup()), startMock({ provider: 'VOBIZ' })]);

    const picker = await screen.findByRole('combobox', { name: 'Call through' });
    expect(picker).toHaveTextContent('Twilio');
    expect(screen.getByText('+14155550100')).toBeInTheDocument();
    fireEvent.mouseDown(picker);
    fireEvent.click(within(await screen.findByRole('listbox')).getByRole('option', { name: 'Vobiz' }));

    // The picked carrier's own Call From number and recording settings show.
    expect(await screen.findByText('+918000000001')).toBeInTheDocument();
    expect(screen.queryByText('Live transcript')).not.toBeInTheDocument();
    await startWhenReady();

    expect(await screen.findByText('Connecting…')).toBeInTheDocument();
  });

  it('offers no choice with one carrier set up: it names it and calls through it', async () => {
    const onlyTwilio = setup({ providers: [carrier('TWILIO'), carrier('VOBIZ', { configured: false, missing: ['auth_id'] })] });
    open([setupMock(onlyTwilio), startMock({ provider: 'TWILIO' })]);

    expect(await screen.findByTestId('call-provider-name')).toHaveTextContent('Call throughTwilio');
    expect(screen.queryByRole('combobox', { name: 'Call through' })).not.toBeInTheDocument();
    await startWhenReady();

    expect(await screen.findByText('Connecting…')).toBeInTheDocument();
  });

  it('links to the Vobiz section of the Tech portal when Vobiz refused for missing setup', async () => {
    const onlyVobiz = setup({
      provider: 'VOBIZ',
      from_number: '+918000000001',
      providers: [carrier('TWILIO', { configured: false, missing: ['account_sid'] }), carrier('VOBIZ', { missing: ['auth_id', 'phone_number'] })],
    });
    open([setupMock(onlyVobiz), startMock({ provider: 'VOBIZ' }, { ok: false, code: 'VOBIZ_NOT_CONFIGURED', message: 'Vobiz is not configured.', log_id: null })]);
    await startWhenReady();

    const notice = await screen.findByTestId('vobiz-setup-notice');
    expect(within(notice).getByText('Vobiz is not set up')).toBeInTheDocument();
    expect(within(notice).getByText('Missing: Auth ID, Phone Number')).toBeInTheDocument();
    const link = within(notice).getByRole('link', { name: /Configure Vobiz/ });
    expect(link.getAttribute('href')).toMatch(/\/\?section=VOBIZ$/);
    expect(screen.queryByText('Vobiz is not configured.')).not.toBeInTheDocument();
  });

  it('asks a non-administrator to have the carrier configured when neither is set up', async () => {
    const none = setup({
      configured: false,
      provider: null,
      from_number: null,
      can_configure: false,
      missing: ['account_sid'],
      providers: [carrier('TWILIO', { configured: false, missing: ['account_sid'] }), carrier('VOBIZ', { configured: false })],
    });
    open([setupMock(none)]);

    const notice = await screen.findByTestId('twilio-setup-notice');
    expect(within(notice).getByText('Missing: Account SID')).toBeInTheDocument();
    expect(within(notice).getByText('Ask a Tech portal administrator to configure Twilio.')).toBeInTheDocument();
    expect(screen.queryByRole('combobox', { name: 'Call through' })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Start Call' })).toBeDisabled();
  });

  it('offers only End on a Vobiz call, which cannot mute or hold, also when minimized', async () => {
    open([setupMock(setup({ provider: 'VOBIZ' })), startMock({ provider: 'VOBIZ' })]);
    await startWhenReady();
    await screen.findByText('Connecting…');
    act(() => (created.sockets.at(-1) as FakeSocket).push(CRM_CALL_EVENT, { log_id: 'log-1', status: 'IN_PROGRESS' }));

    expect(screen.getByRole('button', { name: 'End call' })).toBeEnabled();
    expect(screen.queryByRole('button', { name: 'Mute' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Hold' })).not.toBeInTheDocument();
    expect(screen.getByTestId('call-hold-unavailable')).toHaveTextContent('Mute and hold are not available on Vobiz calls.');

    fireEvent.click(screen.getByRole('button', { name: 'Minimize' }));
    const bar = screen.getByTestId('call-window-minimized');
    expect(within(bar).queryByRole('button', { name: 'Mute' })).not.toBeInTheDocument();
    expect(within(bar).getByRole('button', { name: 'End call' })).toBeInTheDocument();
  });

  it('brings back a live Vobiz call after a reload without mute or hold, even when Twilio is the default', async () => {
    mount([setupMock(setup())], {
      id: 'log-1',
      entity_type: 'CREATOR_LEAD',
      entity_id: 'creator-1',
      contact_name: 'Asha Rao',
      contact_value: '9812345678',
      from_number: '+918000000001',
      status: 'IN_PROGRESS',
      answered_at: new Date().toISOString(),
      muted: false,
      on_hold: false,
      call_provider: 'VOBIZ',
      transcript_segments: [],
    });

    const win = await screen.findByRole('dialog', { name: 'Call · Asha Rao' });
    expect(within(win).getByText('In call')).toBeInTheDocument();
    expect(await within(win).findByTestId('call-hold-unavailable')).toBeInTheDocument();
    expect(within(win).queryByRole('button', { name: 'Mute' })).not.toBeInTheDocument();
  });

  it('keeps mute and hold on a Twilio call', async () => {
    open([setupMock(setup()), startMock({ provider: 'TWILIO' })]);
    await startWhenReady();
    await screen.findByText('Connecting…');

    expect(screen.getByRole('button', { name: 'Mute' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Hold' })).toBeInTheDocument();
    expect(screen.queryByTestId('call-hold-unavailable')).not.toBeInTheDocument();
  });
});
