import type { CallLogRow, CrmCallEvent } from '../../src/pages/calls/queries';

/** A finished real-time AI call through Vobiz, with every detail the drawer shows. */
export const callLog = (over: Partial<CallLogRow> = {}): CallLogRow => ({
  id: 'log-1',
  entity_type: 'VENUE_LEAD',
  contact_name: 'Asha Cafe',
  contact_value: '+919000000001',
  status: 'COMPLETED',
  error_message: null,
  duration_seconds: 95,
  recording_url: 'https://media.example.test/rec-1.mp3',
  transcript: null,
  transcript_segments: [
    { seq: 1, speaker: 'AGENT', text: 'Hello, calling about hosting at your cafe', at: null },
    { seq: 2, speaker: 'LEAD', text: 'What is the price per table?', at: null },
  ],
  summary: { status: 'READY', text: 'The owner wants a price list.', sentiment: 'POSITIVE', outcome: 'Send pricing' },
  from_number: '+918000000000',
  mode: 'AI',
  call_provider: 'VOBIZ',
  ai_engine: 'REALTIME',
  ai_model: 'gpt-realtime',
  cost_amount: null,
  cost_currency: null,
  billed_seconds: 120,
  hangup_cause: 'NORMAL_CLEARING',
  created_by: 'user-7',
  created_at: '2026-12-01T10:00:00.000Z',
  ...over,
});

export const callEvent = (over: Partial<CrmCallEvent> = {}): CrmCallEvent => ({
  __typename: 'CrmCallEvent',
  id: 'ev-1',
  log_id: 'log-1',
  provider: 'VOBIZ',
  mode: 'AI',
  kind: 'AI_TURN',
  level: 'INFO',
  message: 'Agent answered',
  stt_ms: 120,
  llm_first_token_ms: 340,
  tts_first_audio_ms: 210,
  total_ms: 700,
  data: '',
  created_at: '2026-12-01T10:00:05.000Z',
  ...over,
});
