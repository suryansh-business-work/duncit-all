import type { NotetakerAvailability, NotetakerHealth, NotetakerMeetingDetail, NotetakerMeetingRow, NotetakerSettings } from '../src/operations';

/** A finished CRM meeting about a venue lead, with notes ready and not yet reviewed. */
export const detail = (over: Partial<NotetakerMeetingDetail> = {}): NotetakerMeetingDetail => ({
  id: 'm1',
  title: 'Cafe Aroma walkthrough',
  status: 'COMPLETED',
  bot_name: 'Duncit CRM Note Taker',
  scheduled_at: '2026-12-22T09:00:00.000Z',
  started_at: '2026-12-22T09:01:00.000Z',
  duration_seconds: 1830,
  participants: 3,
  owner_name: 'Riya Sharma',
  notes_status: 'READY',
  link: { kind: 'CRM_LEAD', entity_type: 'VENUE_LEAD', entity_id: 'lead-1', label: 'Cafe Aroma' },
  source: 'CRM',
  meeting_url: 'https://meet.google.com/abc-defg-hij',
  failure_reason: '',
  auto_join: true,
  admitted_at: '2026-12-22T09:02:00.000Z',
  ended_at: '2026-12-22T09:32:30.000Z',
  language: 'mixed',
  consent_confirmed_by: 'Riya Sharma',
  consent_confirmed_at: '2026-12-21T18:00:00.000Z',
  notes: {
    summary: 'Walked through the venue and agreed the trial pod.',
    decisions: ['Trial pod on Saturday'],
    blockers: [],
    requirements: ['Projector'],
    objections: [],
    commitments: [],
    follow_ups: ['Send the contract'],
    completed_work: [],
    outputs: [],
    action_items: [{ text: 'Share the quote', owner: 'Riya', due: 'Friday', done: false }],
  },
  notes_error: '',
  reviewed_by: '',
  reviewed_at: null,
  crm_activity_id: '',
  segments_total: 6,
  segments_done: 6,
  transcript_ready: true,
  events: [
    { at: '2026-12-22T09:01:00.000Z', action: 'JOIN', by: 'system', note: '' },
    { at: '2026-12-22T09:40:00.000Z', action: 'TRANSCODED', by: 'system', note: 'six parts' },
  ],
  ...over,
});

export const row = (over: Partial<NotetakerMeetingRow> = {}): NotetakerMeetingRow => {
  const { id, title, status, bot_name, scheduled_at, started_at, duration_seconds, participants, owner_name, notes_status, link } = detail();
  return { id, title, status, bot_name, scheduled_at, started_at, duration_seconds, participants, owner_name, notes_status, link, ...over };
};

export const availability = (over: Partial<NotetakerAvailability> = {}): NotetakerAvailability => ({
  enabled: true,
  reason: '',
  bot_name: 'Duncit AI Note Taker',
  calendar_connected: true,
  calendar_email: 'riya@duncit.com',
  calendar_auto_join: false,
  sees_all: true,
  ...over,
});

export const health = (over: Partial<NotetakerHealth> = {}): NotetakerHealth => ({
  worker_configured: true,
  worker_reachable: true,
  worker_error: '',
  worker_active: 1,
  worker_max: 2,
  worker_cpu_percent: 41.26,
  worker_memory_percent: 62,
  worker_disk_free_gb: 120.5,
  host_cpu_percent: 35,
  host_memory_percent: 70.2,
  host_disk_free_gb: 80,
  paused: false,
  pause_reason: '',
  queue: [
    { status: 'QUEUED', count: 2 },
    { status: 'SCHEDULED', count: 0 },
  ],
  meetings_today: 7,
  failed_today: 0,
  ai_cost_today_usd: 0.4213,
  checked_at: '2026-12-23T10:00:00.000Z',
  ...over,
});

export const settings = (over: Partial<NotetakerSettings> = {}): NotetakerSettings => ({
  enabled: true,
  sources: [
    { source: 'AI', enabled: true, bot_name: 'Duncit AI Note Taker' },
    { source: 'CRM', enabled: true, bot_name: 'Duncit CRM Note Taker' },
    { source: 'ONBOARDING', enabled: false, bot_name: 'Duncit Onboarding Note Taker' },
    { source: 'EMPLOYEE', enabled: true, bot_name: 'Duncit Employee Note Taker' },
  ],
  max_concurrent: 2,
  max_minutes: 90,
  segment_seconds: 300,
  alone_minutes: 5,
  audio_retention_hours: 0,
  transcript_retention_days: 365,
  pause_cpu_percent: 85,
  pause_memory_percent: 85,
  min_free_disk_gb: 20,
  max_queue: 20,
  default_language: 'mixed',
  consent_message: 'This meeting is recorded by Duncit.',
  updated_at: '2026-12-20T08:00:00.000Z',
  ...over,
});
