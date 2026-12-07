/** The rows the onboarding integration queries return, as the portal reads them. */

export interface ApiParam {
  name: string;
  in: string;
  type: string;
  required: boolean;
  description: string;
}

export interface ApiEndpoint {
  id: string;
  group: string;
  method: string;
  path: string;
  summary: string;
  scope: string;
  applicant_proof: string;
  params: ApiParam[];
  request_example: string | null;
  response_example: string;
  testable: boolean;
}

export interface ApiCatalogue {
  base_url: string;
  auth_header: string;
  scopes: string[];
  events: string[];
  endpoints: ApiEndpoint[];
}

export interface Integration {
  key: string;
  kind: string;
  name: string;
  enabled: boolean;
  scopes: string[];
  rate_limit_per_minute: number;
  key_prefix: string | null;
  key_last_used_at: string | null;
  last_success_at: string | null;
  last_failure_at: string | null;
  last_error: string;
  updated_at: string | null;
}

export interface CallbackHook {
  id: string;
  name: string;
  url: string;
  events: string[];
  secret_hint: string;
  enabled: boolean;
  last_success_at: string | null;
  last_failure_at: string | null;
  updated_at: string | null;
}

export interface Delivery {
  id: string;
  channel: string;
  event: string;
  idempotency_key: string;
  correlation_id: string;
  status: string;
  attempts: number;
  next_attempt_at: string | null;
  last_error: string;
  test: boolean;
  created_at: string | null;
}

export interface IntegrationLog {
  id: string;
  kind: string;
  status: string;
  source: string | null;
  integration: string;
  event_type: string;
  correlation_id: string;
  applicant_id: string;
  meeting_id: string;
  request_no: string;
  crm_lead_id: string;
  duration_ms: number;
  retry_count: number;
  error: string;
  summary: string;
  request: string;
  response: string;
  delivery_id: string | null;
  created_at: string | null;
}

export interface EventChannel {
  event: string;
  email: boolean;
  openwa: boolean;
  openwa_available: boolean;
  openwa_text: string;
  replaces_aisensy: boolean;
}

export interface ChannelSettings {
  openwa_account: string;
  events: EventChannel[];
  updated_at: string | null;
}

export interface HealthRow {
  key: string;
  name: string;
  kind: string;
  enabled: boolean;
  healthy: boolean;
  last_success_at: string | null;
  last_failure_at: string | null;
}

export interface IntegrationHealth {
  integrations: HealthRow[];
  deliveries_pending: number;
  deliveries_failed: number;
  deliveries_dead: number;
  openwa_connected_accounts: string[];
}

export interface IntegrationCheck {
  key: string;
  status: string;
  message: string;
  detail: string;
}

export interface ApiTestResult {
  endpoint_id: string;
  ok: boolean;
  duration_ms: number;
  correlation_id: string;
  response: string;
  error: string;
}
