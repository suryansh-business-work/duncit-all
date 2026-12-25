import type { NotetakerAvailability, NotetakerDeliveryRow, NotetakerHealth, NotetakerMeetingDetail, NotetakerMeetingRow, NotetakerSettings } from '../src/operations';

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
  has_recording: false,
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
  login_state: 'SIGNED_IN',
  login_checked_at: '2026-12-23T09:59:00.000Z',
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

type SourceSetting = NotetakerSettings['sources'][number];
type DeliveryRule = SourceSetting['deliveries'][number];

/** A send rule: the full minutes by email to one address, once the owner reviewed them. */
export const rule = (over: Partial<DeliveryRule> = {}): DeliveryRule => ({
  id: 'rule-1',
  label: 'Sales team email',
  enabled: true,
  channel: 'EMAIL',
  content: 'MOM',
  targets: ['sales@duncit.com'],
  include_owner: true,
  trigger: 'AFTER_REVIEW',
  schedule: 'NOW',
  delay_minutes: 30,
  at_time: '18:00',
  whatsapp_campaign: '',
  ...over,
});

export const ALL_SECTIONS = ['summary', 'action_items', 'decisions', 'blockers', 'requirements', 'objections', 'commitments', 'follow_ups', 'completed_work', 'outputs'];

const sourceSetting = (source: SourceSetting['source'], bot_name: string, enabled = true, over: Partial<SourceSetting> = {}): SourceSetting => ({
  source,
  enabled,
  bot_name,
  language: '',
  notes_language: 'same',
  consent_message: '',
  mom_sections: ALL_SECTIONS,
  deliveries: [],
  ...over,
});

/** One message of a rule for one recipient. */
export const delivery = (over: Partial<NotetakerDeliveryRow> = {}): NotetakerDeliveryRow => ({
  id: 'd1',
  meeting_id: 'm1',
  rule_id: 'rule-1',
  rule_label: 'Sales team email',
  channel: 'EMAIL',
  content: 'MOM',
  target: 'sales@duncit.com',
  run_at: '2026-12-22T10:00:00.000Z',
  status: 'SENT',
  attempts: 1,
  error: '',
  sent_at: '2026-12-22T10:00:05.000Z',
  ...over,
});

export const settings = (over: Partial<NotetakerSettings> = {}): NotetakerSettings => ({
  enabled: true,
  sources: [
    sourceSetting('AI', 'Duncit AI Note Taker'),
    sourceSetting('CRM', 'Duncit CRM Note Taker', true, { language: 'hi', notes_language: 'hinglish', consent_message: 'Recorded by Duncit CRM.', mom_sections: ['summary', 'action_items'], deliveries: [rule()] }),
    sourceSetting('ONBOARDING', 'Duncit Onboarding Note Taker', false),
    sourceSetting('EMPLOYEE', 'Duncit Employee Note Taker'),
  ],
  max_concurrent: 2,
  max_minutes: 90,
  segment_seconds: 300,
  alone_minutes: 5,
  no_show_minutes: 15,
  admission_minutes: 15,
  silence_minutes: 15,
  silence_warning_minutes: 1,
  silence_message: 'Leaving soon.',
  alert_email: '',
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
