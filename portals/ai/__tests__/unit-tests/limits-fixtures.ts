import type { Allowance, LimitRequest, LimitSettings, LimitsOverview, SubscriptionReport, UsageReport, UsageRow } from '../../src/pages/limits/queries';

/** One allowance: a person on the default limit with a little used. */
export const allowance = (over: Partial<Allowance> = {}): Allowance => ({
  id: 'USER:u1',
  scope: 'USER',
  key: 'u1',
  name: 'Meera Rao',
  email: 'meera@duncit.com',
  limit_usd: 5,
  limit_tokens: null,
  bonus_usd: 0,
  used_usd: 1.25,
  used_tokens: 1200,
  calls: 4,
  blocked_calls: 0,
  percent: 25,
  state: 'OK',
  custom: false,
  note: '',
  last_used_at: '2026-12-01T10:00:00.000Z',
  updated_by_name: '',
  ...over,
});

export const channel = (key: string, over: Partial<Allowance> = {}): Allowance =>
  allowance({ id: `CHANNEL:${key}`, scope: 'CHANNEL', key, name: key, email: '', ...over });

export const settings = (over: Partial<LimitSettings> = {}): LimitSettings => ({
  enabled: true,
  period: 'MONTH',
  default_user_usd: 5,
  default_user_limit_tokens: null,
  default_channel_usd: 5,
  exempt_tasks: ['moderation.pod'],
  email_admins: true,
  email_users: true,
  alert_emails: ['ops@duncit.com'],
  updated_by_name: '',
  updated_at: '2026-12-01T10:00:00.000Z',
  started_at: '2026-12-01T10:00:00.000Z',
  ...over,
});

export const overview = (over: Partial<LimitsOverview> = {}): LimitsOverview => ({
  settings: { enabled: true, period: 'MONTH', started_at: '2026-12-01T10:00:00.000Z', default_user_usd: 5 },
  period_start: '2026-12-01T00:00:00.000Z',
  resets_at: '2027-01-01T00:00:00.000Z',
  used_usd: 6.5,
  used_tokens: 9000,
  calls: 40,
  blocked_calls: 3,
  channels: [channel('MWEB'), channel('NATIVE'), channel('PORTAL'), channel('SYSTEM', { limit_usd: null, calls: 0, used_usd: 0, state: 'UNLIMITED' })],
  people_total: 12,
  people_near: 2,
  people_reached: 1,
  people_blocked: 1,
  top_people: [allowance()],
  pending_requests: 2,
  subscription: { calls: 30, people: 3, estimated_tokens: 5000, duncit_cost_usd: 0.25 },
  unpriced_models: [],
  ...over,
});

export const row = (over: Partial<UsageRow> = {}): UsageRow => ({
  key: 'u1',
  name: 'Meera Rao',
  detail: 'meera@duncit.com',
  calls: 4,
  skipped_calls: 1,
  total_tokens: 1200,
  cost_usd: 1.25,
  last_at: '2026-12-01T10:00:00.000Z',
  ...over,
});

export const report = (over: Partial<UsageReport> = {}): UsageReport => ({
  range_days: 30,
  calls: 4,
  skipped_calls: 1,
  total_tokens: 1200,
  cost_usd: 1.25,
  by_person: [row()],
  by_app: [row({ key: 'crm', name: 'CRM', detail: '' })],
  by_device: [row({ key: 'Chrome on Windows', name: 'Chrome on Windows', detail: '' })],
  by_platform: [],
  by_feature: [row({ key: 'ask_duncit.chat', name: 'Ask Duncit chat', detail: 'Ask Duncit' })],
  by_model: [row({ key: '', name: '', detail: '' })],
  series: [{ date: '2026-12-01', calls: 4, total_tokens: 1200, cost_usd: 1.25 }],
  ...over,
});

export const subscriptionReport = (over: Partial<SubscriptionReport> = {}): SubscriptionReport => ({
  range_days: 30,
  calls: 30,
  people: 2,
  estimated_tokens: 5000,
  duncit_cost_usd: 0.25,
  by_person: [
    { id: 'u1:Claude', user_id: 'u1', name: 'Meera Rao', email: 'meera@duncit.com', client_name: 'Claude', calls: 25, failed_calls: 1, tools_used: 4, estimated_tokens: 4000, last_at: '2026-12-01T10:00:00.000Z' },
    { id: 'u2:ChatGPT', user_id: 'u2', name: '', email: '', client_name: 'ChatGPT', calls: 5, failed_calls: 0, tools_used: 1, estimated_tokens: 1000, last_at: '2026-12-01T09:00:00.000Z' },
  ],
  by_client: [{ key: 'Claude', name: 'Claude', calls: 25, estimated_tokens: 4000 }],
  series: [{ date: '2026-12-01', calls: 30, estimated_tokens: 5000 }],
  ...over,
});

export const request = (over: Partial<LimitRequest> = {}): LimitRequest => ({
  id: 'r1',
  user_id: 'u1',
  user_name: 'Meera Rao',
  user_email: 'meera@duncit.com',
  scope: 'USER',
  key: 'u1',
  requested_usd: 10,
  reason: 'Writing the December campaign',
  app_name: 'CRM',
  limit_usd: 5,
  used_usd: 5,
  status: 'PENDING',
  granted_usd: null,
  grant_mode: null,
  decision_note: '',
  decided_by_name: '',
  decided_at: null,
  created_at: '2026-12-01T10:00:00.000Z',
  ...over,
});
