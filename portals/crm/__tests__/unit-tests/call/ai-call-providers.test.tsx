import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import type { MockedResponse } from '@apollo/client/testing';
import { AiCallDialog, type AiCallLead } from '@/components/call';
import {
  CRM_AI_CALL_OPTIONS,
  CRM_CALL_FROM_NUMBER,
  CRM_CALL_PROMPTS,
  CRM_CALL_SETUP,
  START_CRM_AI_CALL,
  type AiCallOptions,
  type CallSetup,
} from '@/api/call.gql';
import { getCallSocket } from '@/lib/callSocket';
import { clearToken, setToken } from '@/lib/session';
import { renderWithApollo } from '../helpers/renderWithApollo';
import type { FakeSocket } from './fakeSocket';
import { carrier, carrierSetup } from './carrierFixtures';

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
// The shared model picker has its own suite: a plain input stands in, reporting the typed id the same way.
vi.mock('@duncit/shell', async (original) => ({
  ...(await original<object>()),
  ModelSelect: ({ label, value, onChange }: { label: string; value: string; onChange: (model: string) => void }) => (
    <input aria-label={label} value={value} onChange={(e) => onChange(e.target.value)} />
  ),
}));

const lead: AiCallLead = { to: '9812345678', entityType: 'VENUE_LEAD', entityId: 'venue-1', displayName: 'Grand Hall', contactName: 'Meera Shah' };

const SETUP = carrierSetup();

const base: MockedResponse[] = [
  {
    request: { query: CRM_CALL_PROMPTS, variables: { filter: { is_active: true } } },
    result: {
      data: {
        crmCallPrompts: [
          { id: 'p1', name: 'Venue pitch', description: '', context: 'ctx', language: 'auto', is_active: true, created_by: null, created_at: null, updated_at: null },
        ],
      },
    },
    maxUsageCount: 5,
  },
  { request: { query: CRM_CALL_FROM_NUMBER }, result: { data: { crmCallFromNumber: '+14155550100' } } },
];
const setupMock = (value: CallSetup = SETUP): MockedResponse => ({ request: { query: CRM_CALL_SETUP }, result: { data: { crmCallSetup: value } }, maxUsageCount: 5 });
const optionsMock = (over: Partial<AiCallOptions> = {}): MockedResponse => ({
  request: { query: CRM_AI_CALL_OPTIONS },
  result: {
    data: { crmAiCallOptions: { realtime_available: true, stt_model: 'saarika:v2.5', tts_model: 'bulbul:v2', voices: ['priya', 'abhilash'], default_voice: 'priya', ...over } },
  },
});
const startMock = (extra: Record<string, unknown>, result: Record<string, unknown> = {}): MockedResponse => ({
  request: {
    query: START_CRM_AI_CALL,
    variables: { entity_type: 'VENUE_LEAD', id: 'venue-1', contact_number: '9812345678', prompt_id: 'p1', contact_name: 'Meera Shah', ...extra },
  },
  result: { data: { startCrmAiCall: { ok: true, message: 'Call placed', code: null, log_id: 'log-ai', external_id: 'V1', ...result } } },
});

const choose = async (field: string | RegExp, option: string) => {
  await waitFor(() => expect(screen.getByRole('combobox', { name: field })).not.toHaveAttribute('aria-disabled', 'true'));
  fireEvent.mouseDown(screen.getByRole('combobox', { name: field }));
  fireEvent.click(within(await screen.findByRole('listbox')).getByRole('option', { name: option }));
};

beforeEach(() => setToken('fixture-agent'));
afterEach(() => {
  clearToken();
  getCallSocket();
  created.sockets.length = 0;
});

describe('AiCallDialog — carriers and model', () => {
  it('places a real-time Vobiz call with its own voices and the picked AI model', async () => {
    renderWithApollo(<AiCallDialog open lead={lead} onClose={vi.fn()} />, [
      ...base,
      setupMock(),
      optionsMock(),
      startMock({ voice: 'abhilash', provider: 'VOBIZ', ai_model: 'gpt-5-mini' }),
    ]);

    await choose(/Static Content prompt/, 'Venue pitch');
    expect(await screen.findByText('Twilio AI calls answer one turn at a time.')).toBeInTheDocument();
    expect(screen.queryByText('Real-time')).not.toBeInTheDocument();

    await choose('Call through', 'Vobiz');
    expect(screen.getByText('Real-time')).toBeInTheDocument();
    expect(screen.getByText(/listens and answers as the lead speaks/)).toBeInTheDocument();
    fireEvent.mouseDown(screen.getByRole('combobox', { name: /Servam voice/ }));
    const voices = await screen.findByRole('listbox');
    const abhilash = await within(voices).findByRole('option', { name: 'Abhilash' });
    expect(within(voices).getAllByRole('option').map((o) => o.textContent)).toEqual(['Default (Priya)', 'Priya', 'Abhilash']);
    fireEvent.click(abhilash);
    fireEvent.change(screen.getByRole('textbox', { name: 'AI model' }), { target: { value: 'gpt-5-mini' } });
    fireEvent.click(screen.getByRole('button', { name: 'Start AI call' }));

    expect(await screen.findByText('AI VOICE')).toBeInTheDocument();
  });

  it('keeps the turn-based voices for Twilio and sends the default model by leaving it out', async () => {
    renderWithApollo(<AiCallDialog open lead={lead} onClose={vi.fn()} />, [...base, setupMock(), startMock({ voice: 'anushka', provider: 'TWILIO' })]);

    await choose(/Static Content prompt/, 'Venue pitch');
    await waitFor(() => expect(screen.getByRole('combobox', { name: 'Call through' })).toHaveTextContent('Twilio'));
    await choose(/Servam voice/, 'Anushka (female)');
    fireEvent.click(screen.getByRole('button', { name: 'Start AI call' }));

    expect(await screen.findByText('AI VOICE')).toBeInTheDocument();
  });

  it('starts a new carrier on its default voice', async () => {
    renderWithApollo(<AiCallDialog open lead={lead} onClose={vi.fn()} />, [...base, setupMock(), optionsMock({ voices: [], default_voice: '' })]);

    await choose(/Static Content prompt/, 'Venue pitch');
    await waitFor(() => expect(screen.getByRole('combobox', { name: 'Call through' })).toHaveTextContent('Twilio'));
    await choose(/Servam voice/, 'Anushka (female)');
    await choose('Call through', 'Vobiz');

    // An unknown voice list leaves only the Tech portal default, and it is the one selected.
    fireEvent.mouseDown(screen.getByRole('combobox', { name: /Servam voice/ }));
    const voices = await screen.findByRole('listbox');
    expect(within(voices).getAllByRole('option').map((o) => o.textContent)).toEqual(['Default (Tech portal)']);
    expect(within(voices).getByRole('option', { name: 'Default (Tech portal)' })).toHaveAttribute('aria-selected', 'true');
  });

  it('links to the Vobiz section of the Tech portal when Vobiz refused for missing setup', async () => {
    const onlyVobiz: CallSetup = {
      ...SETUP,
      provider: 'VOBIZ',
      providers: [carrier('TWILIO', { configured: false, missing: ['account_sid'] }), carrier('VOBIZ', { missing: ['auth_token'] })],
    };
    renderWithApollo(<AiCallDialog open lead={lead} onClose={vi.fn()} />, [
      ...base,
      setupMock(onlyVobiz),
      optionsMock(),
      startMock({ voice: null, provider: 'VOBIZ' }, { ok: false, code: 'VOBIZ_NOT_CONFIGURED', message: 'Vobiz is not configured.', log_id: null }),
    ]);

    await choose(/Static Content prompt/, 'Venue pitch');
    expect(await screen.findByTestId('call-provider-name')).toHaveTextContent('Vobiz');
    fireEvent.click(screen.getByRole('button', { name: 'Start AI call' }));

    const notice = await screen.findByTestId('vobiz-setup-notice');
    expect(within(notice).getByRole('link', { name: /Configure Vobiz/ })).toHaveAttribute('href', expect.stringMatching(/\/\?section=VOBIZ$/));
    expect(within(notice).getByText('Missing: Auth Token')).toBeInTheDocument();
    expect(screen.queryByText('Vobiz is not configured.')).toBeNull();
  });
});
