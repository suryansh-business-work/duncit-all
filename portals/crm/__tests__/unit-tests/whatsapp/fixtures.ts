import { vi } from 'vitest';
import type { MockedResponse } from '@apollo/client/testing';
import type { ContactDetail, ContactFacets, ContactRow, GroupRow } from '@/pages/tools/whatsapp/browser/browser.gql';
import { WA_CONTACT_FACETS } from '@/pages/tools/whatsapp/browser/browser.gql';
import {
  WA_AI_JOB,
  WA_OPS_STATUS,
  type WaAiJobView,
  type WaChatMessage,
  type WaGatewayLogRow,
  type WaLeadListRow,
  type WaLogSummaryView,
  type WaSafetyView,
} from '@/components/wa-shared/waOps.gql';
import { WA_ACCOUNTS, type WaAccount } from '@/components/wa-shared/waAccounts.gql';
import type { WaExtraction } from '@/pages/tools/whatsapp/whatsappQueries';

/**
 * A WhatsApp extraction job as the server reports it. `__typename` is set
 * because the WA documents select through fragments, and Apollo's cache only
 * matches a fragment against a typed object.
 */
export const extractionJob = (overrides: Partial<WaExtraction> = {}): WaExtraction & { __typename: 'WaExtraction' } => ({
  __typename: 'WaExtraction',
  id: 'job-1',
  status: 'RUNNING',
  phase: 'contacts',
  total: 0,
  processed: 0,
  valid: 0,
  invalid: 0,
  duplicates: 0,
  communities: 0,
  groups: 0,
  members: 0,
  hidden: 0,
  named: 0,
  already_leads: 0,
  duncit_users: 0,
  account_phone: null,
  accounts_total: 1,
  accounts_done: 0,
  error: null,
  started_at: '2026-09-18T09:00:00.000Z',
  finished_at: null,
  ...overrides,
});

/** A linked account (or a free place for one), typed for the same fragment reason. */
export const waAccount = (overrides: Partial<WaAccount> = {}): WaAccount & { __typename: 'WaConnection' } => ({
  __typename: 'WaConnection',
  id: 'default',
  status: 'DISCONNECTED',
  phone: null,
  name: null,
  is_linked: false,
  engine: 'whatsapp-web.js',
  last_error: null,
  connected_at: null,
  ...overrides,
});

/** An account that is linked and connected. */
export const connectedAccount = (overrides: Partial<WaAccount> = {}): WaAccount & { __typename: 'WaConnection' } =>
  waAccount({ status: 'CONNECTED', phone: '919812345678', is_linked: true, connected_at: '2026-11-20T10:00:00.000Z', ...overrides });

/** Two connected accounts, the second one named. */
export const twoAccounts = () => [connectedAccount(), connectedAccount({ id: 'a1', phone: '919800000002', name: 'Meera' })];

/** The account list, whatever it was asked with. */
export const accountsMock = (accounts: WaAccount[] = [connectedAccount()]): MockedResponse => ({
  request: { query: WA_ACCOUNTS, variables: () => true },
  result: { data: { waAccounts: accounts } },
  maxUsageCount: Number.POSITIVE_INFINITY,
});

/** The sending limits with today's use, all healthy. */
export const safety = (overrides: Partial<WaSafetyView> = {}): WaSafetyView & { __typename: 'WaSafety' } => ({
  __typename: 'WaSafety',
  account_id: 'default',
  account_phone: null,
  daily_limit: 60,
  hourly_limit: 15,
  new_contacts_daily_limit: 30,
  min_gap_seconds: 45,
  max_gap_seconds: 120,
  send_from: '09:00',
  send_until: '21:00',
  cooldown_days: 7,
  max_consecutive_failures: 3,
  check_numbers: true,
  opt_out_keywords: ['stop'],
  opt_out_footer: 'Reply STOP to not get these messages.',
  auto_pause: true,
  sync_messages: true,
  sent_today: 12,
  sent_last_hour: 3,
  new_contacts_today: 5,
  consecutive_failures: 0,
  next_send_at: null,
  health: 'OK',
  reasons: [],
  ...overrides,
});

/** The header's one request, as often as it is asked. */
export const opsMock = (
  overrides: Partial<WaSafetyView> = {},
  summary: Partial<WaLogSummaryView> = {},
): MockedResponse => ({
  request: { query: WA_OPS_STATUS },
  result: {
    data: {
      waSafety: safety(overrides),
      waLogSummary: { __typename: 'WaLogSummary', open_errors: 0, open_warnings: 0, last_error_at: null, ...summary },
    },
  },
  maxUsageCount: Number.POSITIVE_INFINITY,
});

export const gatewayLog = (overrides: Partial<WaGatewayLogRow> = {}): WaGatewayLogRow & { __typename: 'WaGatewayLog' } => ({
  __typename: 'WaGatewayLog',
  id: 'log-1',
  account_id: null,
  level: 'ERROR',
  source: 'session',
  code: 'SESSION_NOT_READY',
  message: 'The session is not ready.',
  detail: 'Error: session is not active (409)',
  action: 'RECONNECT',
  count: 4,
  first_at: '2026-11-29T08:00:00.000Z',
  last_at: '2026-11-30T08:00:00.000Z',
  ai_advice: null,
  resolved_at: null,
  resolved_by_name: null,
  resolved_note: null,
  ...overrides,
});

export const chatMessage = (overrides: Partial<WaChatMessage> = {}): WaChatMessage & { __typename: 'WaLeadMessage' } => ({
  __typename: 'WaLeadMessage',
  id: 'm1',
  account_phone: null,
  direction: 'IN',
  group_name: null,
  kind: 'TEXT',
  text: 'Hello there',
  media_url: null,
  file_name: null,
  mime_type: null,
  has_media: false,
  status: 'RECEIVED',
  error: null,
  sent_by_name: null,
  broadcast_id: null,
  sent_at: '2026-11-30T08:00:00.000Z',
  ...overrides,
});

export const contactRow = (overrides: Partial<ContactRow> = {}): ContactRow => ({
  id: 'u1',
  phone: '919000000001',
  display_name: 'Ravi Kumar',
  push_name: 'Ravi',
  verified_name: null,
  number_hidden: false,
  country: 'IN',
  groups: [{ jid: 'g1@g.us', name: 'Bandra Brunch Club', community_name: 'Mumbai Foodies', is_admin: true }],
  communities: [{ jid: 'c1@g.us', name: 'Mumbai Foodies' }],
  groups_count: 1,
  admin_of: 1,
  messages_count: 9,
  last_message_at: '2026-11-29T08:00:00.000Z',
  last_message_text: 'Who is coming on Sunday?',
  is_business: false,
  is_my_contact: false,
  is_blocked: false,
  is_lead: false,
  is_duncit_user: false,
  accounts: ['919812345678'],
  extracted_at: '2026-11-30T06:00:00.000Z',
  duncit_user: null,
  ...overrides,
});

export const contactDetail = (overrides: Partial<ContactDetail> = {}): ContactDetail & { __typename: 'WaContact' } => ({
  __typename: 'WaContact',
  id: 'u1',
  phone: '919000000001',
  name: 'Ravi K',
  display_name: 'Ravi Kumar',
  push_name: 'Ravi',
  short_name: null,
  verified_name: null,
  number_hidden: false,
  country: 'IN',
  source_account: '919812345678',
  accounts: ['919812345678'],
  groups: [{ jid: 'g1@g.us', name: 'Bandra Brunch Club', community_name: null, is_admin: true }],
  communities: [],
  admin_of: 1,
  messages_count: 9,
  last_message_at: null,
  last_message_text: null,
  is_business: true,
  is_my_contact: true,
  is_blocked: false,
  is_lead: false,
  extracted_at: '2026-11-30T06:00:00.000Z',
  duncit_user: null,
  ...overrides,
});

export const groupRow = (overrides: Partial<GroupRow> = {}): GroupRow => ({
  id: 'gr1',
  group_jid: 'g1@g.us',
  name: 'Bandra Brunch Club',
  community_name: 'Mumbai Foodies',
  members_count: 120,
  visible_members: 80,
  is_announce: true,
  is_admin: false,
  accounts: ['919812345678'],
  group_created_at: null,
  synced_at: null,
  ai_city: 'Mumbai',
  ai_area: null,
  ai_topic: 'Food',
  ai_tags: ['brunch', 'weekend'],
  ai_user_type: 'Resident',
  ...overrides,
});

export const leadList = (overrides: Partial<WaLeadListRow> = {}): WaLeadListRow & { __typename: 'WaLeadList' } => ({
  __typename: 'WaLeadList',
  id: 'list-1',
  name: 'Sunday football',
  description: '',
  kind: 'MANUAL',
  leads_count: 10,
  sendable_count: 8,
  updated_at: null,
  filter: null,
  ...overrides,
});

export const aiJob = (overrides: Partial<WaAiJobView> = {}): WaAiJobView & { __typename: 'WaAiJob' } => ({
  __typename: 'WaAiJob',
  id: 'ai-1',
  mode: 'GROUPS',
  status: 'RUNNING',
  total: 40,
  processed: 10,
  tagged: 7,
  error: null,
  started_at: null,
  finished_at: null,
  ...overrides,
});

export const aiJobMock = (job: WaAiJobView | null, uses = Number.POSITIVE_INFINITY): MockedResponse => ({
  request: { query: WA_AI_JOB },
  result: { data: { waAiJob: job } },
  maxUsageCount: uses,
});

const FACETS: ContactFacets = {
  groups: [
    { value: 'g1@g.us', label: 'Bandra Brunch Club', count: 80 },
    { value: 'g2@g.us', label: 'Pune Runners', count: 20 },
  ],
  communities: [{ value: 'c1@g.us', label: 'Mumbai Foodies', count: 90 }],
  countries: [{ value: 'IN', label: 'IN', count: 100 }],
  accounts: [{ value: '919812345678', label: '+919812345678', count: 100 }],
};

export const facetsMock = (facets: ContactFacets = FACETS): MockedResponse => ({
  request: { query: WA_CONTACT_FACETS, variables: () => true },
  result: { data: { waContactFacets: facets } },
  maxUsageCount: Number.POSITIVE_INFINITY,
});

/** A list query answering every page with the same rows, its variables recorded by `seen`. */
export const pageMock = (query: MockedResponse['request']['query'], root: string, items: object[], total = items.length) => {
  const seen = vi.fn((_variables: Record<string, unknown>) => true);
  const mock: MockedResponse = {
    request: { query, variables: seen },
    result: { data: { [root]: { total, items } } },
    maxUsageCount: Number.POSITIVE_INFINITY,
  };
  const inputs = () => seen.mock.calls.map(([variables]) => variables.input as Record<string, unknown>);
  return { mock, seen, inputs };
};

/** A mutation whose variables are recorded, answered by `result`. */
export const recordingMock = (query: MockedResponse['request']['query'], result: MockedResponse['result']) => {
  const seen = vi.fn((_variables: Record<string, unknown>) => true);
  const mock: MockedResponse = { request: { query, variables: seen }, result, maxUsageCount: Number.POSITIVE_INFINITY };
  return { mock, seen };
};
