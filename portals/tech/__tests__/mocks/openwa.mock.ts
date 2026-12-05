/**
 * Typed fixtures for the Tech › OpenWA specs, shaped like the server's answers (openwa.schema.ts).
 * Each factory takes overrides so a spec states only what it is about.
 */
import type {
  OpenWaAccount,
  OpenWaAnalytics,
  OpenWaAuditRow,
  OpenWaCapability,
  OpenWaChatHistory,
  OpenWaCoverage,
  OpenWaDiagnostics,
  OpenWaEvent,
  OpenWaEvidence,
  OpenWaHistoryMessage,
  OpenWaSettings,
} from '@duncit/gql-types';

export const account = (over: Partial<OpenWaAccount> = {}): OpenWaAccount => ({ id: 'acc-1', phone: '919800000001', name: 'Sales', status: 'CONNECTED', is_primary: true, blocked: false, ...over });

export const diagnostics = (over: Partial<OpenWaDiagnostics> = {}): OpenWaDiagnostics => ({
  checked_at: '2026-12-02T10:00:00.000Z',
  reachable: true,
  gateway_version: '1.4.0',
  assessed_version: '1.4.0',
  version_drift: false,
  engine: 'WWEBJS',
  unassessed: 0,
  accounts: [account(), account({ id: 'acc-2', name: null, phone: null, status: 'DISCONNECTED', is_primary: false, blocked: true })],
  webhooks: [{ account_id: 'acc-1', status: 'REGISTERED', webhook_id: 'w1', active: true, last_triggered_at: '2026-12-02T09:00:00.000Z', message: 'ok' }],
  last_event_at: '2026-12-02T09:30:00.000Z',
  events_last_24h: 42,
  delivery_failures: 0,
  checks: [
    { key: 'gateway', state: 'OK', message: 'Gateway answers.' },
    { key: 'version', state: 'WARN', message: 'Drift.' },
    { key: 'mystery', state: 'FAIL', message: 'Unknown check.' },
  ],
  gateways: [
    { engine: 'whatsapp-web.js', configured: true, reachable: true, version: '1.4.0', message: 'The gateway answers.' },
    { engine: 'baileys', configured: true, reachable: true, version: '1.5.0', message: 'Baileys answers.' },
  ],
  ...over,
});

export const evidence = (over: Partial<OpenWaEvidence> = {}): OpenWaEvidence => ({
  status: 'OK',
  verification: 'VERIFIED',
  source: 'OPENWA_LIVE',
  live: true,
  synced_at: '2026-12-02T10:00:00.000Z',
  timezone: 'Asia/Kolkata',
  scope: { account_id: 'acc-1', account_phone: '919800000001', chat_id: '120363@g.us', chat_kind: 'GROUP' },
  capability: { op: 'MessageController_getChatHistory', tool: 'openwa_chat_history', access: 'READ', engines: 'ALL', engine: 'WWEBJS', supported: true },
  evidence_ids: ['e1'],
  page: { limit: 50, offset: 0, returned: 2, has_more: false, complete: true },
  error: null,
  reasons: [],
  data_json: null,
  ...over,
});

export const message = (over: Partial<OpenWaHistoryMessage> = {}): OpenWaHistoryMessage => ({
  id: 'm1',
  chat_id: '120363@g.us',
  direction: 'IN',
  sender_id: '919811111111@c.us',
  sender_name: 'Asha',
  sender_phone: '919811111111',
  type: 'chat',
  text: 'Hello team',
  timestamp: '2026-12-02T09:00:00.000Z',
  quoted_id: null,
  quoted_text: null,
  mentions: [],
  forwarded: false,
  has_media: false,
  media_mime_type: null,
  media_file_name: null,
  media_size_bytes: null,
  delivery_status: 'READ',
  reactions: [],
  ...over,
});

export const history = (over: Partial<OpenWaChatHistory> = {}): OpenWaChatHistory => ({
  evidence: evidence(),
  chat: { jid: '120363@g.us', kind: 'GROUP', name: 'Hosts Lucknow', is_community: true, community_jid: '120999@g.us', description: 'All hosts', participants_count: 12 },
  messages: [
    message(),
    message({
      id: 'm2', direction: 'OUT', sender_name: null, sender_phone: null, sender_id: null, text: 'See attached', timestamp: null, forwarded: true, quoted_id: 'm1', quoted_text: 'Hello team',
      mentions: ['919811111111@c.us'], reactions: [{ emoji: '+1', sender_id: '919811111111@c.us' }], has_media: true, media_file_name: 'plan.pdf', media_mime_type: 'application/pdf', media_size_bytes: 2048, delivery_status: null,
    }),
    message({ id: 'm3', has_media: true, text: '', quoted_text: null, quoted_id: 'm9' }),
  ],
  live_read_at: '2026-12-02T10:00:00.000Z',
  cache_newest_at: '2026-12-02T08:00:00.000Z',
  ...over,
});

export const event = (over: Partial<OpenWaEvent> = {}): OpenWaEvent => ({
  id: 'ev1', event: 'message.reaction', account_id: 'acc-1', chat_id: '120363@g.us', message_id: 'm1',
  occurred_at: '2026-12-02T09:00:00.000Z', received_at: '2026-12-02T09:00:01.000Z', deliveries: 1, idempotency_key: 'k-1', data_json: '{"emoji":"+1"}', ...over,
});

export const capability = (over: Partial<OpenWaCapability> = {}): OpenWaCapability => ({
  op: 'ChatController_getChats', method: 'GET', path: '/sessions/{id}/chats', area: 'chats', access: 'READ', status: 'IMPLEMENTED', tool: 'openwa_chats_list', engines: 'ALL', outward: false,
  reason: null, note: 'Lists chats.', enabled: true, engine_supported: true, executable: true, verified: true, last_ok_at: null, last_failed_at: null, last_failure: null, test: { verification: 'VERIFIED', checked_at: '2026-12-02T08:00:00.000Z', http_status: 200, message: 'ok' }, gap: null,
  input_schema_json: JSON.stringify({ type: 'object', properties: { account_id: { type: 'string' }, limit: { type: 'number', default: 20 } }, required: ['account_id', 'limit'] }),
  ...over,
});

export const coverage = (over: Partial<OpenWaCoverage> = {}): OpenWaCoverage => ({
  assessed_version: '1.4.0', engine: 'WWEBJS', total: 207, tested: 40, verified: 35, gaps: 12, returned: 3,
  engines: ['whatsapp-web.js', 'baileys'], eligible: 151, mapped: 150, missing: 1, executable: 140, failed: 2, pending_verification: 105, excluded: 56,
  discoverable: 150, enabled: 145, disabled: 5, engine_unsupported: 0, live_tested: 40,
  coverage_pct: 99.3, executable_pct: 92.7, verified_pct: 23.2, last_ok_at: '2026-12-02T08:00:00.000Z', last_failed_at: null,
  by_engine: [
    { engine: 'whatsapp-web.js', connected: true, can_run: 137, only_here: 14, coverage_pct: 91.3 },
    { engine: 'baileys', connected: false, can_run: 136, only_here: 13, coverage_pct: 90.7 },
  ],
  by_area_coverage: [{ area: 'chats', eligible: 20, mapped: 20, executable: 19, verified: 5, coverage_pct: 100 }],
  by_status: [{ key: 'IMPLEMENTED', count: 150 }], by_access: [{ key: 'READ', count: 100 }], by_area: [{ key: 'chats', count: 20 }, { key: 'groups', count: 30 }], by_reason: [],
  rows: [
    capability(),
    capability({ op: 'MessageController_sendText', method: 'POST', path: '/sessions/{id}/messages/text', access: 'WRITE', tool: 'openwa_send_text', outward: true, note: '', test: null, input_schema_json: JSON.stringify({ type: 'object', properties: { chatId: { type: 'string', examples: ['919811111111'] }, text: { type: 'string' } }, required: ['chatId', 'text'] }) }),
    capability({ op: 'SessionController_forceKill', access: 'DESTRUCTIVE', status: 'EXCLUDED', tool: null, enabled: false, engine_supported: null, reason: 'Kills the browser', test: null, gap: 'Never tested', input_schema_json: null }),
    capability({ op: 'GroupController_leave', access: 'DESTRUCTIVE', tool: 'openwa_group_leave', note: '', input_schema_json: JSON.stringify({ type: 'object', properties: { groupId: { type: 'string' } }, required: ['groupId'] }) }),
  ],
  ...over,
});

export const analytics = (over: Partial<OpenWaAnalytics> = {}): OpenWaAnalytics => ({
  days: 30, since: '2026-11-02T00:00:00.000Z', timezone: 'Asia/Kolkata', calls: 25, events: 80,
  calls_by_day: [{ day: '2026-12-01', ok: 10, refused: 2, failed: 1 }, { day: '2026-12-02', ok: 9, refused: 1, failed: 2 }],
  top_capabilities: [{ key: 'MessageController_getChatHistory', count: 12 }], by_via: [{ key: 'PORTAL', count: 20 }, { key: 'MCP', count: 5 }],
  refusals_by_code: [{ key: 'FORBIDDEN', count: 3 }], sends_by_account: [], events_by_type: [{ key: 'message', count: 70 }],
  ...over,
});

export const auditRow = (over: Partial<OpenWaAuditRow> = {}): OpenWaAuditRow => ({
  id: 'a1', at: '2026-12-02T09:00:00.000Z', user_id: 'u1', user_name: 'tech@duncit.com', via: 'PORTAL', op: 'MessageController_sendText', tool: 'openwa_send_text', access: 'WRITE',
  account_id: 'acc-1', chat_id: '919811111111@c.us', outcome: 'REFUSED', code: 'RATE_LIMITED', http_status: 429, verification: 'UNVERIFIED', reason: 'Follow-up', input_summary: 'chatId=…', duration_ms: 12,
  ...over,
});

export const settings = (over: Partial<OpenWaSettings> = {}): OpenWaSettings => ({
  read_roles: ['TECH_MANAGER'], write_roles: ['TECH_MANAGER'], destructive_roles: ['TECH_MANAGER'], assignable_roles: ['TECH_MANAGER', 'CRM_MANAGER', 'COMMUNICATIONS_MANAGER', 'NEW_SEAT'],
  disabled_capabilities: ['SessionController_forceKill'], blocked_accounts: [], blocked_chats: [], group_writes_need_allowlist: false, allowed_write_chats: [],
  writes_per_minute: 10, writes_per_hour: 120, sends_per_day_per_account: 200, event_retention_days: 30, audit_retention_days: 365, events_enabled: true,
  webhook_url_set: true, updated_by: 'admin@duncit.com', updated_at: '2026-12-01T10:00:00.000Z',
  ...over,
});
