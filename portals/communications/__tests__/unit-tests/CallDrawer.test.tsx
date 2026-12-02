import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { renderWithProviders } from '../testkit';
import { callEvent, callLog } from '../mocks/call-log.mock';

const m = vi.hoisted(() => ({
  events: [] as unknown[] | undefined,
  eventsError: undefined as unknown,
  eventVars: [] as unknown[],
  refresh: vi.fn(),
  notify: vi.fn(),
}));
vi.mock('@apollo/client/react', async (io) => ({
  ...(await io<typeof import('@apollo/client/react')>()),
  useQuery: (_doc: unknown, options?: { variables?: unknown }) => {
    m.eventVars.push(options?.variables);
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
const metric = (label: string) => screen.getByText(label, { selector: 'dt' }).nextElementSibling as HTMLElement;
const section = (name: string) => screen.getByRole('heading', { name }).closest('section') as HTMLElement;

beforeEach(() => {
  m.events = [];
  m.eventsError = undefined;
  m.eventVars = [];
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
    expect(metric('Duration')).toHaveTextContent('1:35');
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
