import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import type { MockedResponse } from '@apollo/client/testing';
import { CallSessionProvider, useCallWindow, type CallLead } from '@/components/call-window';
import { incomingCallState } from '@/components/call-window/incomingCall';
import { CRM_CALL_SETUP, MY_ACTIVE_CRM_CALL, RECONCILE_CRM_CALL, START_CRM_PORTAL_CALL, type CallSetup } from '@/api/call.gql';
import { CRM_CALL_EVENT, CRM_CALL_TRANSCRIPT_EVENT, getCallSocket } from '@/lib/callSocket';
import { clearToken, setToken } from '@/lib/session';
import { renderWithApollo } from '../helpers/renderWithApollo';
import type { FakeSocket } from './fakeSocket';
import { inAppOff } from './carrierFixtures';

/** Calls put through in steps (whose phone rings when) and calls coming in to the agent. */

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

const SETUP: CallSetup = {
  configured: true,
  missing: [],
  from_number: '+918065000000',
  agent_number: '+919800000000',
  agent_source: 'PROFILE',
  recording_enabled: true,
  live_transcription: true,
  can_configure: false,
  provider: null,
  providers: [],
};
const setupMock: MockedResponse = { request: { query: CRM_CALL_SETUP }, result: { data: { crmCallSetup: SETUP } }, maxUsageCount: 10 };
const activeMock = (call: Record<string, unknown> | null = null): MockedResponse => ({
  request: { query: MY_ACTIVE_CRM_CALL },
  result: { data: { myActiveCrmCall: call } },
});
const startMock: MockedResponse = {
  request: {
    query: START_CRM_PORTAL_CALL,
    variables: { entity_type: 'CREATOR_LEAD', id: 'creator-1', contact_number: '9812345678', contact_name: 'Asha Rao' },
  },
  result: { data: { startCrmPortalCall: { ok: true, message: 'Calling', code: null, log_id: 'log-1', external_id: 'CA1' } } },
};
const reconcileMock = (logId: string): MockedResponse => ({
  request: { query: RECONCILE_CRM_CALL, variables: { log_id: logId } },
  result: { data: { reconcileCrmCall: { ok: true, message: 'Synced', log_id: logId, status: null } } },
  maxUsageCount: 20,
});

function Opener() {
  const calls = useCallWindow();
  return (
    <button type="button" onClick={() => calls?.openCall(lead)}>
      open Asha Rao
    </button>
  );
}

const renderApp = (mocks: MockedResponse[], active: Record<string, unknown> | null = null) =>
  renderWithApollo(
    <CallSessionProvider>
      <Opener />
    </CallSessionProvider>,
    [activeMock(active), inAppOff, reconcileMock('log-1'), reconcileMock('in-1'), ...mocks]
  );

const socket = () => created.sockets.at(-1) as FakeSocket;
const push = (event: string, payload: Record<string, unknown>) => act(() => socket().push(event, payload));
const motion = () => screen.getByTestId('call-stage-avatar').getAttribute('data-motion');

const RINGING_IN = {
  log_id: 'in-1',
  direction: 'INBOUND',
  status: 'RINGING',
  entity_type: 'VENUE_LEAD',
  entity_id: 'venue-9',
  contact_value: '+919811122233',
  contact_name: 'Ravi Cafe',
  call_phase: null,
};

beforeEach(() => setToken('fixture-agent'));

afterEach(() => {
  clearToken();
  getCallSocket();
  created.sockets.length = 0;
});

describe('call window — a call put through in steps', () => {
  it('says whose phone rings, keeps the clock at zero until both are on the line, then starts it', async () => {
    renderApp([setupMock, startMock]);
    fireEvent.click(screen.getByRole('button', { name: 'open Asha Rao' }));
    const start = await screen.findByRole('button', { name: 'Start Call' });
    await waitFor(() => expect(start).toBeEnabled());
    fireEvent.click(start);
    await screen.findByText('Connecting…');

    push(CRM_CALL_EVENT, { log_id: 'log-1', status: 'RINGING', call_phase: 'AGENT_RINGING', direction: 'OUTBOUND' });
    expect(screen.getByText('Your phone is ringing. Pick up and the contact is dialled.')).toBeInTheDocument();
    expect(motion()).toBe('ringing');

    push(CRM_CALL_EVENT, { log_id: 'log-1', status: 'RINGING', call_phase: 'LEAD_RINGING' });
    expect(screen.getByText('Ringing the contact…')).toBeInTheDocument();

    // A status with no phase keeps the last one known.
    push(CRM_CALL_EVENT, { log_id: 'log-1', status: 'RINGING' });
    expect(screen.getByText('Ringing the contact…')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Mute' })).toBeDisabled();
    expect(screen.getByTestId('call-duration')).toHaveTextContent('Duration 0:00');

    push(CRM_CALL_EVENT, { log_id: 'log-1', status: 'IN_PROGRESS', call_phase: 'CONNECTED', answered_at: new Date().toISOString() });
    expect(screen.getByText('In call')).toBeInTheDocument();
    expect(motion()).toBe('talking');
    expect(screen.getByRole('button', { name: 'Mute' })).toBeEnabled();
    expect(screen.queryByTestId('call-incoming-note')).not.toBeInTheDocument();
  });

  it('shows the transcript as a chat: the contact on one side and the agent on the other', async () => {
    renderApp([setupMock, startMock]);
    fireEvent.click(screen.getByRole('button', { name: 'open Asha Rao' }));
    const start = await screen.findByRole('button', { name: 'Start Call' });
    await waitFor(() => expect(start).toBeEnabled());
    fireEvent.click(start);
    await screen.findByText('Connecting…');

    push(CRM_CALL_TRANSCRIPT_EVENT, { log_id: 'log-1', seq: 1, speaker: 'LEAD', text: 'Hello?', confidence: 0.9, at: null });
    push(CRM_CALL_TRANSCRIPT_EVENT, { log_id: 'log-1', seq: 2, speaker: 'AGENT', text: 'Hi, this is Duncit', confidence: 0.9, at: '2026-12-15T10:00:00.000Z' });

    const lines = within(screen.getByTestId('call-transcript')).getAllByRole('listitem');
    expect(lines.map((l) => l.getAttribute('data-speaker'))).toEqual(['LEAD', 'AGENT']);
    expect(lines[0]).toHaveTextContent(/^ContactHello\?$/);
    expect(lines[1]).toHaveTextContent(/^You · .+Hi, this is Duncit$/);
  });
});

describe('call window — a call coming in', () => {
  it('opens by itself with the caller, says to answer on the phone, then follows the call', async () => {
    renderApp([setupMock]);
    await act(async () => {
      await Promise.resolve();
    });
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();

    push(CRM_CALL_EVENT, RINGING_IN);

    const win = await screen.findByRole('dialog', { name: 'Call · Ravi Cafe' });
    expect(within(win).getByText('Incoming call')).toBeInTheDocument();
    expect(within(win).getByTestId('call-incoming-note')).toHaveTextContent('Answer on your phone.');
    // The call runs from the caller to our line.
    expect(within(win).getByText('+919811122233')).toBeInTheDocument();
    expect(await within(win).findByText('+918065000000')).toBeInTheDocument();
    expect(motion()).toBe('ringing');

    push(CRM_CALL_EVENT, { ...RINGING_IN, status: 'IN_PROGRESS', call_phase: 'CONNECTED', answered_at: new Date().toISOString() });
    expect(within(win).getByText('In call')).toBeInTheDocument();
    expect(within(win).queryByTestId('call-incoming-note')).not.toBeInTheDocument();
  });

  it('leaves the call the agent is on alone when another one comes in', async () => {
    renderApp([setupMock, startMock]);
    fireEvent.click(screen.getByRole('button', { name: 'open Asha Rao' }));
    const start = await screen.findByRole('button', { name: 'Start Call' });
    await waitFor(() => expect(start).toBeEnabled());
    fireEvent.click(start);
    await screen.findByText('Connecting…');

    push(CRM_CALL_EVENT, RINGING_IN);

    expect(screen.getByRole('dialog', { name: 'Call · Asha Rao' })).toBeInTheDocument();
    expect(screen.queryByText('Incoming call')).not.toBeInTheDocument();
  });

  it('opens nothing for a call that is not coming in, is already over, or has no lead', async () => {
    renderApp([setupMock]);
    push(CRM_CALL_EVENT, { ...RINGING_IN, direction: 'OUTBOUND' });
    push(CRM_CALL_EVENT, { ...RINGING_IN, status: 'NO_ANSWER' });
    push(CRM_CALL_EVENT, { ...RINGING_IN, entity_id: null });
    push(CRM_CALL_EVENT, { ...RINGING_IN, log_id: null });
    await act(async () => {
      await Promise.resolve();
    });
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('brings back a call still coming in after a reload', async () => {
    renderApp([setupMock], {
      id: 'in-1',
      entity_type: 'VENUE_LEAD',
      entity_id: 'venue-9',
      contact_name: '',
      contact_value: '+919811122233',
      from_number: '+918065000000',
      status: 'RINGING',
      answered_at: null,
      call_phase: null,
      direction: 'INBOUND',
      muted: false,
      on_hold: false,
      call_provider: 'VOBIZ',
      transcript_segments: [],
    });

    const win = await screen.findByRole('dialog', { name: 'Call · +919811122233' });
    expect(within(win).getByText('Incoming call')).toBeInTheDocument();
  });
});

describe('incomingCallState', () => {
  it('names an unnamed caller by number and starts with nothing said', () => {
    const state = incomingCallState({ ...RINGING_IN, contact_name: null, status: 'RINGING' } as never);
    expect(state).toMatchObject({
      lead: { to: '+919811122233', entityType: 'VENUE_LEAD', entityId: 'venue-9', displayName: '+919811122233', contactName: undefined },
      logId: 'in-1',
      status: 'RINGING',
      answeredAt: null,
      phase: null,
      direction: 'INBOUND',
      segments: [],
      provider: 'VOBIZ',
    });
  });

  it('keeps an empty number when the server sent none, and the phase it reports', () => {
    const state = incomingCallState({ ...RINGING_IN, contact_value: null, contact_name: null, call_phase: 'AGENT_RINGING', answered_at: undefined } as never);
    expect(state?.lead).toMatchObject({ to: '', displayName: '' });
    expect(state?.phase).toBe('AGENT_RINGING');
  });

  it('keeps the time a call already answered elsewhere started, so the clock is right', () => {
    const at = '2026-12-15T10:00:00.000Z';
    expect(incomingCallState({ ...RINGING_IN, status: 'IN_PROGRESS', answered_at: at, call_phase: 'CONNECTED' } as never)).toMatchObject({
      status: 'IN_PROGRESS',
      answeredAt: at,
      phase: 'CONNECTED',
    });
  });

  it('is null for a caller with no lead type', () => {
    expect(incomingCallState({ ...RINGING_IN, entity_type: null } as never)).toBeNull();
  });
});
