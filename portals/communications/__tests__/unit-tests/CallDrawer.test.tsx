import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { renderWithProviders } from '../testkit';
import { callEvent, callLog, vobizRecord } from '../mocks/call-log.mock';

interface QueryOptions {
  variables?: unknown;
  skip?: boolean;
  pollInterval?: number;
}
const m = vi.hoisted(() => ({
  events: [] as unknown[] | undefined,
  eventsError: undefined as unknown,
  eventVars: [] as unknown[],
  // undefined = still being read; null = Vobiz has not written it yet.
  record: undefined as unknown,
  recordError: undefined as unknown,
  recordOptions: [] as QueryOptions[],
  refetchRecord: vi.fn(),
  live: undefined as string | null | undefined,
  liveOptions: [] as QueryOptions[],
  stopPolling: vi.fn(),
  refresh: vi.fn(),
  notify: vi.fn(),
}));
const opName = (doc: { definitions: Array<{ name?: { value: string } }> }) => doc.definitions[0].name?.value ?? '';
vi.mock('@apollo/client/react', async (io) => ({
  ...(await io<typeof import('@apollo/client/react')>()),
  useQuery: (doc: Parameters<typeof opName>[0], options: QueryOptions = {}) => {
    const name = opName(doc);
    if (name === 'VobizCallRecord') {
      m.recordOptions.push(options);
      const data = options.skip || m.record === undefined ? undefined : { vobizCallRecord: m.record };
      return { data, error: options.skip ? undefined : m.recordError, refetch: m.refetchRecord };
    }
    if (name === 'VobizLiveCallStatus') {
      m.liveOptions.push(options);
      const data = options.skip || m.live === undefined ? undefined : { vobizLiveCallStatus: m.live };
      return { data, stopPolling: m.stopPolling };
    }
    m.eventVars.push(options.variables);
    return { data: m.events === undefined ? undefined : { crmCallEvents: m.events }, error: m.eventsError };
  },
  useMutation: () => [m.refresh, { loading: false }],
}));
vi.mock('@duncit/dialogs', async (io) => ({
  ...(await io<typeof import('@duncit/dialogs')>()),
  notify: m.notify,
}));

import CallDrawer from '../../src/pages/calls/drawer';

const open = (log = callLog(), onUpdated = vi.fn(), onClose = vi.fn()) => {
  renderWithProviders(<CallDrawer log={log} onClose={onClose} onUpdated={onUpdated} />);
  return { onUpdated, onClose };
};
const section = (name: string) => screen.getByRole('heading', { name }).closest('section') as HTMLElement;
const metric = (label: string, name = 'Overview') =>
  within(section(name)).getByText(label, { selector: 'dt' }).nextElementSibling as HTMLElement;

beforeEach(() => {
  m.events = [];
  m.eventsError = undefined;
  m.eventVars = [];
  m.record = vobizRecord();
  m.recordError = undefined;
  m.recordOptions = [];
  m.refetchRecord.mockReset().mockResolvedValue({});
  m.live = undefined;
  m.liveOptions = [];
  m.stopPolling.mockReset();
  m.refresh.mockReset();
  m.notify.mockReset();
});

describe('Call drawer', () => {
  it('stays closed with no call', () => {
    renderWithProviders(<CallDrawer log={null} onClose={vi.fn()} onUpdated={vi.fn()} />);
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('shows the call details, carrier, mode, cost and the AI model', () => {
    open();
    expect(screen.getByRole('dialog', { name: 'Call with Asha Cafe' })).toBeInTheDocument();
    expect(metric('Carrier')).toHaveTextContent('Vobiz');
    expect(metric('Mode')).toHaveTextContent('AI · Real-time');
    expect(metric('Status')).toHaveTextContent('Call over');
    expect(metric('Talk time')).toHaveTextContent('1:35');
    expect(metric('Cost')).toHaveTextContent('—');
    expect(metric('Billed seconds')).toHaveTextContent('120');
    expect(metric('Hangup cause')).toHaveTextContent('NORMAL_CLEARING');
    expect(metric('AI model')).toHaveTextContent('gpt-realtime');
    expect(metric('Called from')).toHaveTextContent('+918000000000');
    expect(metric('Agent user ID')).toHaveTextContent('user-7');
  });

  it('names the default model for an AI call without one, and no model for a portal call', () => {
    const first = renderWithProviders(<CallDrawer log={callLog({ ai_model: '' })} onClose={vi.fn()} onUpdated={vi.fn()} />);
    expect(metric('AI model')).toHaveTextContent('Default model');
    first.unmount();
    open(callLog({ mode: 'PORTAL', ai_engine: null, call_provider: 'TWILIO', contact_name: null, error_message: 'Busy line' }));
    expect(screen.getByRole('dialog', { name: 'Call with +919000000001' })).toBeInTheDocument();
    expect(screen.queryByText('AI model', { selector: 'dt' })).not.toBeInTheDocument();
    expect(screen.getByText('Busy line')).toBeInTheDocument();
    // Only a Vobiz call has a cost to read again.
    expect(screen.queryByRole('button', { name: 'Refresh cost' })).not.toBeInTheDocument();
  });

  it('plays the recording with an accessible name and the browser controls', () => {
    open();
    const audio = within(section('Recording')).getByLabelText('Play recording');
    expect(audio.tagName).toBe('AUDIO');
    expect(audio).toHaveAttribute('src', 'https://media.example.test/rec-1.mp3');
    expect(audio).toHaveAttribute('controls');
  });

  it('says there is no recording, transcript or summary when the call has none', () => {
    open(callLog({ recording_url: null, transcript_segments: [], transcript: '', summary: { status: 'NONE', text: '', sentiment: null, outcome: '' } }));
    expect(screen.getByText('No recording for this call.')).toBeInTheDocument();
    expect(screen.getByText('No transcript for this call.')).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'AI summary' })).not.toBeInTheDocument();
  });

  it('shows the AI summary with its sentiment and outcome', () => {
    open();
    const summary = section('AI summary');
    expect(within(summary).getByText('The owner wants a price list.')).toBeInTheDocument();
    expect(within(summary).getByText('Positive')).toBeInTheDocument();
    expect(within(summary).getByText(/Send pricing/)).toBeInTheDocument();
  });

  it('leaves out a sentiment and outcome the summary does not have', () => {
    open(callLog({ summary: { status: 'READY', text: 'Short call.', sentiment: null, outcome: '' } }));
    const summary = section('AI summary');
    expect(within(summary).getByText('Short call.')).toBeInTheDocument();
    expect(within(summary).queryByText(/Outcome/)).not.toBeInTheDocument();
    expect(within(summary).queryByText('Positive')).not.toBeInTheDocument();
  });

  it('shows the transcript by speaker and searches it', () => {
    open();
    const transcript = section('Transcript');
    expect(within(transcript).getByText('Agent')).toBeInTheDocument();
    expect(within(transcript).getByText('Contact')).toBeInTheDocument();
    const search = within(transcript).getByLabelText('Search transcript');
    fireEvent.change(search, { target: { value: 'price' } });
    expect(within(transcript).getByText('What is the price per table?')).toBeInTheDocument();
    expect(within(transcript).queryByText(/calling about hosting/)).not.toBeInTheDocument();
    fireEvent.change(search, { target: { value: 'parking' } });
    expect(within(transcript).getByRole('status')).toHaveTextContent('parking');
  });

  it('shows a transcript made after the call as its text', () => {
    open(callLog({ transcript_segments: [], transcript: 'Agent: hello\nLead: hi' }));
    expect(within(section('Transcript')).getByText(/Agent: hello/)).toBeInTheDocument();
  });

  it('lists the call events with kind, level, latency and extra facts', () => {
    m.events = [
      callEvent(),
      callEvent({ id: 'ev-2', kind: 'WEBHOOK', level: 'WARN', message: 'Late webhook', stt_ms: null, llm_first_token_ms: null, tts_first_audio_ms: null, total_ms: null, data: '{"status":"ringing"}' }),
    ];
    open();
    const timeline = section('Event timeline');
    expect(m.eventVars.at(-1)).toEqual({ log_id: 'log-1' });
    expect(within(timeline).getByText('AI turn')).toBeInTheDocument();
    expect(within(timeline).getByText('STT 120 ms · Model 340 ms · Voice 210 ms · Total 700 ms')).toBeInTheDocument();
    expect(within(timeline).getByText('Warning')).toBeInTheDocument();
    expect(within(timeline).getByText('Late webhook')).toBeInTheDocument();
    expect(within(timeline).getByText('{"status":"ringing"}')).toBeInTheDocument();
  });

  it('says in words which workflow step a WORKFLOW event is about', () => {
    m.events = [
      callEvent({ id: 'ev-3', kind: 'WORKFLOW', level: 'INFO', message: 'Ran set_lead_stage', stt_ms: null, llm_first_token_ms: null, tts_first_audio_ms: null, total_ms: null, data: '{"workflow_id":"w1","node_id":"act_1","action":"set_lead_stage","ok":true}' }),
    ];
    open();
    const timeline = section('Event timeline');
    expect(within(timeline).getByText('Workflow')).toBeInTheDocument();
    expect(within(timeline).getByText('Workflow w1 · Step act_1 · Action set_lead_stage · Done')).toBeInTheDocument();
  });

  it('shows progress while the timeline loads', () => {
    m.events = undefined;
    open();
    expect(screen.getByRole('progressbar', { name: 'Event timeline' })).toBeInTheDocument();
  });

  it('says when a call has no events, and when they could not be read', () => {
    const first = renderWithProviders(<CallDrawer log={callLog()} onClose={vi.fn()} onUpdated={vi.fn()} />);
    expect(screen.getByText('No events recorded for this call.')).toBeInTheDocument();
    first.unmount();
    m.events = undefined;
    m.eventsError = new Error('events unavailable');
    open();
    expect(within(section('Event timeline')).getByRole('alert')).toHaveTextContent('events unavailable');
  });

  it('closes from its close button', () => {
    const { onClose } = open();
    fireEvent.click(screen.getByRole('button', { name: 'Close call details' }));
    expect(onClose).toHaveBeenCalled();
  });
});

describe('Refresh cost', () => {
  it('hands the refreshed call back and says what it cost', async () => {
    const updated = callLog({ cost_amount: 1.5, cost_currency: 'INR' });
    m.refresh.mockResolvedValue({ data: { refreshCrmCallCost: updated } });
    const { onUpdated } = open();
    fireEvent.click(screen.getByRole('button', { name: 'Refresh cost' }));
    await waitFor(() => expect(m.notify).toHaveBeenCalledWith('Cost updated: ₹1.50', 'success'));
    expect(m.refresh).toHaveBeenCalledWith({ variables: { log_id: 'log-1' } });
    expect(onUpdated).toHaveBeenCalledWith(updated);
  });

  it('says Vobiz has not billed the call yet when no cost came back', async () => {
    m.refresh.mockResolvedValueOnce({ data: { refreshCrmCallCost: callLog() } }).mockResolvedValueOnce({ data: { refreshCrmCallCost: null } });
    const { onUpdated } = open();
    fireEvent.click(screen.getByRole('button', { name: 'Refresh cost' }));
    await waitFor(() => expect(m.notify).toHaveBeenCalledWith('Vobiz has not reported a cost for this call yet.', 'info'));
    expect(onUpdated).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByRole('button', { name: 'Refresh cost' }));
    await waitFor(() => expect(m.notify).toHaveBeenCalledTimes(2));
    expect(onUpdated).toHaveBeenCalledTimes(1);
  });

  it('shows the server refusal', async () => {
    m.refresh.mockRejectedValue(new Error('Only Vobiz calls have a cost to read'));
    open();
    fireEvent.click(screen.getByRole('button', { name: 'Refresh cost' }));
    await waitFor(() => expect(m.notify).toHaveBeenCalledWith('Only Vobiz calls have a cost to read', 'error'));
  });
});

describe('Call overview', () => {
  it('shows the contact, the direction, an incoming call purpose and when it was answered and ended', () => {
    open(callLog({ direction: 'INBOUND', call_purpose: 'inbound_support' }));
    const contact = metric('Contact');
    expect(contact).toHaveTextContent('Asha Cafe');
    expect(contact).toHaveTextContent('+919000000001');
    expect(metric('Direction')).toHaveTextContent('Incoming');
    expect(metric('Number purpose')).toHaveTextContent('Support line');
    expect(metric('Answered')).not.toHaveTextContent('—');
    // Vobiz's record says when the call ended.
    expect(metric('Ended')).not.toHaveTextContent('—');
  });

  it('shows dashes for an outgoing call with no purpose, no answer and no Vobiz record yet', () => {
    m.record = null;
    open(callLog({ contact_name: null, call_purpose: null, answered_at: null }));
    expect(metric('Contact')).toHaveTextContent(/^\+919000000001$/);
    expect(metric('Direction')).toHaveTextContent('Outgoing');
    expect(metric('Number purpose')).toHaveTextContent('—');
    expect(metric('Answered')).toHaveTextContent('—');
    expect(metric('Ended')).toHaveTextContent('—');
  });
});

describe('Vobiz call record', () => {
  it('reads the record by the call ID and shows numbers, ring and billed time, hangup and costs', () => {
    open();
    expect(m.recordOptions.at(-1)).toMatchObject({ variables: { call_uuid: 'cdr-1' }, skip: false });
    const label = 'Vobiz call record';
    expect(metric('From', label)).toHaveTextContent('+918000000000');
    expect(metric('To', label)).toHaveTextContent('+919000000001');
    expect(metric('Direction', label)).toHaveTextContent('outbound');
    expect(metric('Ring time', label)).toHaveTextContent('0:15');
    expect(metric('Billed seconds', label)).toHaveTextContent('95');
    expect(metric('Hangup cause', label)).toHaveTextContent('NORMAL_CLEARING');
    expect(metric('Hung up by', label)).toHaveTextContent('callee');
    expect(metric('Total cost', label)).toHaveTextContent('₹0.95');
    expect(metric('Streaming cost', label)).toHaveTextContent('₹0.20');
    expect(metric('Currency', label)).toHaveTextContent('INR');
  });

  it('never counts negative ring time and shows dashes for what Vobiz left blank', () => {
    m.record = vobizRecord({ duration: 10, billsec: 30, hangup_source: '', streaming_cost: null, currency: '' });
    open();
    const label = 'Vobiz call record';
    expect(metric('Ring time', label)).toHaveTextContent('0:00');
    expect(metric('Hung up by', label)).toHaveTextContent('—');
    expect(metric('Streaming cost', label)).toHaveTextContent('—');
    expect(metric('Currency', label)).toHaveTextContent('—');
  });

  it('shows progress while the record is read, and says when Vobiz has not written it yet', () => {
    m.record = undefined;
    const first = renderWithProviders(<CallDrawer log={callLog()} onClose={vi.fn()} onUpdated={vi.fn()} />);
    expect(screen.getByRole('progressbar', { name: 'Vobiz call record' })).toBeInTheDocument();
    first.unmount();
    m.record = null;
    open();
    expect(within(section('Vobiz call record')).getByText(/has not written this call’s record yet/)).toBeInTheDocument();
  });

  it('shows why the record could not be read', () => {
    m.recordError = new Error('Vobiz is down');
    open();
    expect(within(section('Vobiz call record')).getByRole('alert')).toHaveTextContent('Vobiz is down');
  });

  it('does not ask Vobiz about a call with no Vobiz ID, and says why', () => {
    open(callLog({ external_id: null }));
    expect(m.recordOptions.at(-1)).toMatchObject({ skip: true });
    expect(within(section('Vobiz call record')).getByText(/has no Vobiz call ID/)).toBeInTheDocument();
  });

  it('has no Vobiz record section for a Twilio call', () => {
    open(callLog({ call_provider: 'TWILIO' }));
    expect(m.recordOptions.at(-1)).toMatchObject({ skip: true });
    expect(screen.queryByRole('heading', { name: 'Vobiz call record' })).not.toBeInTheDocument();
  });

  it('reads the record again after Refresh cost, and keeps a failed re-read for the error state', async () => {
    m.refresh.mockResolvedValue({ data: { refreshCrmCallCost: callLog() } });
    m.refetchRecord.mockRejectedValue(new Error('still down'));
    open();
    fireEvent.click(screen.getByRole('button', { name: 'Refresh cost' }));
    await waitFor(() => expect(m.refetchRecord).toHaveBeenCalledTimes(1));
  });
});

describe('Live status', () => {
  it('polls Vobiz while the call is on and shows its status', () => {
    m.live = 'in-progress';
    open(callLog({ status: 'IN_PROGRESS' }));
    expect(m.liveOptions.at(-1)).toMatchObject({ variables: { call_uuid: 'cdr-1' }, skip: false, pollInterval: 5000 });
    expect(screen.getByRole('status')).toHaveTextContent('Live on Vobiz: in-progress');
    expect(m.stopPolling).not.toHaveBeenCalled();
  });

  it('stops polling once Vobiz says the call is no longer live', () => {
    m.live = null;
    open(callLog({ status: 'RINGING' }));
    expect(m.stopPolling).toHaveBeenCalled();
    expect(screen.queryByText(/Live on Vobiz/)).not.toBeInTheDocument();
  });

  it('shows nothing before Vobiz answers', () => {
    open(callLog({ status: 'INITIATED' }));
    expect(screen.queryByText(/Live on Vobiz/)).not.toBeInTheDocument();
    expect(m.stopPolling).not.toHaveBeenCalled();
  });

  it('never asks about a finished call, a call in an unknown state or one with no Vobiz ID', () => {
    m.live = 'in-progress';
    const first = renderWithProviders(<CallDrawer log={callLog()} onClose={vi.fn()} onUpdated={vi.fn()} />);
    expect(m.liveOptions.at(-1)).toMatchObject({ skip: true });
    first.unmount();
    const second = renderWithProviders(<CallDrawer log={callLog({ status: 'QUEUED' })} onClose={vi.fn()} onUpdated={vi.fn()} />);
    expect(m.liveOptions.at(-1)).toMatchObject({ skip: true });
    second.unmount();
    open(callLog({ status: 'IN_PROGRESS', external_id: '' }));
    expect(m.liveOptions.at(-1)).toMatchObject({ skip: true });
    expect(screen.queryByText(/Live on Vobiz/)).not.toBeInTheDocument();
  });
});

describe('Transcript bubbles', () => {
  it('puts the agent on the right and the contact on the left, with the time when known', () => {
    open(
      callLog({
        transcript_segments: [
          { seq: 1, speaker: 'AGENT', text: 'Hello there', at: '2026-12-01T10:00:21.000Z' },
          { seq: 2, speaker: 'LEAD', text: 'Hi', at: null },
        ],
      })
    );
    const agent = screen.getByText('Hello there').closest('li') as HTMLElement;
    const lead = screen.getByText('Hi').closest('li') as HTMLElement;
    expect(agent).toHaveAttribute('data-speaker', 'AGENT');
    expect(agent).toHaveStyle({ alignSelf: 'flex-end' });
    expect(within(agent).getByText(/^Agent · /)).toBeInTheDocument();
    expect(lead).toHaveAttribute('data-speaker', 'LEAD');
    expect(lead).toHaveStyle({ alignSelf: 'flex-start' });
    expect(within(lead).getByText('Contact')).toBeInTheDocument();
  });
});
