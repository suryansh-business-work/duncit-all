import type { ApiCatalogue, ApiEndpoint, CallbackHook, ChannelSettings, Delivery, Integration, IntegrationHealth, IntegrationLog } from '../src/types';

export const endpoint = (over: Partial<ApiEndpoint> = {}): ApiEndpoint => ({
  id: 'types',
  group: 'CONFIG',
  method: 'GET',
  path: '/api/onboarding/v1/types',
  summary: 'Onboarding types',
  scope: 'onboarding:config:read',
  applicant_proof: 'NONE',
  params: [],
  request_example: null,
  response_example: '{"types":[]}',
  testable: true,
  ...over,
});

export const catalogue = (over: Partial<ApiCatalogue> = {}): ApiCatalogue => ({
  base_url: '/api/onboarding/v1',
  auth_header: 'x-api-key',
  scopes: ['onboarding:config:read', 'onboarding:meeting:write'],
  events: ['onboarding.meeting.booked', 'onboarding.meeting.cancelled'],
  endpoints: [
    endpoint(),
    endpoint({
      id: 'book',
      group: 'MEETING',
      method: 'POST',
      path: '/api/onboarding/v1/meetings',
      summary: 'Book a meeting',
      scope: 'onboarding:meeting:write',
      applicant_proof: 'EMAIL_CODE',
      params: [{ name: 'slot_at', in: 'body', type: 'string', required: true, description: 'ISO slot start' }],
      request_example: '{"slot_at":"2026-12-10T10:00:00Z"}',
      testable: false,
    }),
  ],
  ...over,
});

export const integration = (over: Partial<Integration> = {}): Integration => ({
  key: 'WEBSITE',
  kind: 'WEBSITE',
  name: 'Website',
  enabled: true,
  scopes: [],
  rate_limit_per_minute: 60,
  key_prefix: null,
  key_last_used_at: null,
  last_success_at: '2026-12-07T09:00:00.000Z',
  last_failure_at: null,
  last_error: '',
  updated_at: null,
  ...over,
});

export const client = (over: Partial<Integration> = {}): Integration =>
  integration({ key: 'API_1a2b3c4d', kind: 'API_CLIENT', name: 'Partner CRM', scopes: ['onboarding:config:read'], key_prefix: 'dk_live_ab', ...over });

export const hook = (over: Partial<CallbackHook> = {}): CallbackHook => ({
  id: 'h1',
  name: 'Partner hook',
  url: 'https://hooks.partner.example/duncit',
  events: ['onboarding.meeting.booked'],
  secret_hint: 'a1b2',
  enabled: true,
  last_success_at: null,
  last_failure_at: null,
  updated_at: null,
  ...over,
});

export const delivery = (over: Partial<Delivery> = {}): Delivery => ({
  id: 'd1',
  channel: 'WEBHOOK',
  event: 'onboarding.meeting.booked',
  idempotency_key: 'idem-1',
  correlation_id: 'corr-1',
  status: 'FAILED',
  attempts: 2,
  next_attempt_at: null,
  last_error: 'HTTP 500',
  test: false,
  created_at: '2026-12-07T09:00:00.000Z',
  ...over,
});

export const channels = (over: Partial<ChannelSettings> = {}): ChannelSettings => ({
  openwa_account: '',
  updated_at: null,
  events: [
    { event: 'onboarding.email.verification', email: true, openwa: false, openwa_available: false, openwa_text: '', replaces_aisensy: false },
    { event: 'onboarding.meeting.booked', email: true, openwa: false, openwa_available: true, openwa_text: 'Hi {{name}}', replaces_aisensy: true },
  ],
  ...over,
});

export const health = (over: Partial<IntegrationHealth> = {}): IntegrationHealth => ({
  integrations: [
    { key: 'WEBSITE', name: 'Website', kind: 'WEBSITE', enabled: true, healthy: true, last_success_at: null, last_failure_at: null },
    { key: 'OPENWA', name: 'OpenWA', kind: 'OPENWA', enabled: true, healthy: false, last_success_at: null, last_failure_at: null },
    { key: 'MCP', name: 'Duncit MCP', kind: 'MCP', enabled: false, healthy: false, last_success_at: null, last_failure_at: null },
  ],
  deliveries_pending: 1,
  deliveries_failed: 2,
  deliveries_dead: 3,
  openwa_connected_accounts: ['acc-main'],
  ...over,
});

export const log = (over: Partial<IntegrationLog> = {}): IntegrationLog => ({
  id: 'l1',
  kind: 'CALLBACK',
  status: 'FAILED',
  source: 'API',
  integration: 'API_1a2b3c4d',
  event_type: 'onboarding.meeting.booked',
  correlation_id: 'corr-1',
  applicant_id: 'u1',
  meeting_id: 'm1',
  request_no: 'DUN-HOST-1',
  crm_lead_id: '',
  duration_ms: 42,
  retry_count: 1,
  error: 'HTTP 500',
  summary: 'Callback failed',
  request: '{"phone":"******0100"}',
  response: 'not json',
  delivery_id: 'd1',
  created_at: '2026-12-07T09:00:00.000Z',
  ...over,
});
