import type { MockedResponse } from '@apollo/client/testing';
import { WA_LEAD_LISTS, WA_OPS_STATUS, type WaLeadListRow } from '@/components/wa-shared/waOps.gql';
import {
  WA_LEAD_FACETS,
  type BroadcastPreview,
  type BroadcastRow,
  type LeadDetail,
  type LeadFacets,
  type LeadRow,
} from '@/pages/user-leads/waLeads.gql';

/** Rows of the WhatsApp Leads area, as the server sends them, and the reads every page of it makes. */
export const leadRow = (over: Partial<LeadRow> = {}): LeadRow => ({
  id: 'l1',
  phone: '919876543210',
  name: 'Asha Rao',
  push_name: 'asha',
  imported_at: '2026-05-02T10:20:00.000Z',
  country: 'IN',
  city: 'Lucknow',
  area: 'Gomti Nagar',
  user_type: 'Parent',
  tags: ['VIP'],
  ai_tags: ['Foodie', 'vip'],
  stage: 'NEW',
  number_status: 'ON_WHATSAPP',
  is_duncit_user: false,
  do_not_campaign: false,
  opted_out_at: null,
  messages_sent: 2,
  messages_received: 1,
  group_messages: 14,
  last_message_at: '2026-11-20T10:00:00.000Z',
  last_message_text: 'See you there',
  last_received_at: '2026-11-20T10:00:00.000Z',
  source_groups: [{ jid: 'g1@g.us', name: 'Weekend Treks', community_name: 'Mumbai Foodies' }],
  source_communities: [{ jid: 'c1@g.us', name: 'Mumbai Foodies' }],
  ...over,
});

export const leadDetail = (over: Partial<LeadDetail> = {}): LeadDetail => ({
  ...leadRow(),
  contact_jid: '919876543210@c.us',
  source_account: '919800000001',
  is_business: false,
  is_my_contact: true,
  is_group_admin: true,
  state: 'Uttar Pradesh',
  language: 'Hindi',
  ai_summary: 'Wants weekend events for children.',
  ai_confidence: 0.82,
  ai_tagged_at: '2026-11-21T10:00:00.000Z',
  notes: 'Met at the Sunday walk',
  list_ids: ['m1'],
  do_not_campaign_reason: null,
  do_not_campaign_at: null,
  do_not_campaign_by: null,
  number_checked_at: '2026-11-19T10:00:00.000Z',
  last_sent_at: '2026-11-18T10:00:00.000Z',
  has_replied: true,
  duncit_user: null,
  ...over,
});

const value = (name: string, count: number) => ({ __typename: 'WaFacetValue', value: name, label: name, count });
export const leadFacets: LeadFacets = {
  cities: [value('Lucknow', 12), value('Pune', 3)],
  areas: [value('Gomti Nagar', 4)],
  states: [value('Uttar Pradesh', 12)],
  countries: [value('IN', 15)],
  user_types: [value('Parent', 5)],
  languages: [value('Hindi', 9)],
  tags: [value('VIP', 2)],
  groups: [{ ...value('g1@g.us', 7), label: 'Weekend Treks' }],
  communities: [{ ...value('c1@g.us', 7), label: 'Mumbai Foodies' }],
  stages: [value('NEW', 10)],
};

export const manualList: WaLeadListRow = {
  id: 'm1',
  name: 'Sunday walkers',
  description: 'People from the walk',
  kind: 'MANUAL',
  filter: null,
  leads_count: 12,
  sendable_count: 9,
  updated_at: '2026-11-21T10:00:00.000Z',
};
export const smartList: WaLeadListRow = {
  id: 's1',
  name: 'Lucknow parents',
  description: '',
  kind: 'SMART',
  filter: {
    match: 'ALL',
    rules: [
      { field: 'city', op: 'in', value: null, values: ['Lucknow'] },
      { field: 'source_group_jids', op: 'in', value: null, values: ['g1@g.us'] },
    ],
    groups: [{ match: 'ANY', rules: [{ field: 'has_replied', op: 'is_true', value: null, values: [] }] }],
  },
  leads_count: 1,
  sendable_count: 0,
  updated_at: null,
};

export const broadcastRow = (over: Partial<BroadcastRow> = {}): BroadcastRow => ({
  id: 'b1',
  account_id: null,
  account_phone: null,
  name: 'Diwali walk',
  status: 'RUNNING',
  pause_reason: null,
  kind: 'TEXT',
  text: 'Hi {{name|there}}, join our walk',
  media_url: null,
  file_name: null,
  total: 40,
  sent: 10,
  failed: 1,
  skipped: 4,
  pending: 25,
  replied: 3,
  created_by_name: 'Ravi',
  created_at: '2026-11-29T10:00:00.000Z',
  started_at: '2026-11-29T11:00:00.000Z',
  finished_at: null,
  next_send_at: '2026-11-30T11:00:00.000Z',
  days_left: 1,
  ...over,
});

export const preview = (over: Partial<BroadcastPreview> = {}): BroadcastPreview => ({
  matched: 12,
  eligible: 9,
  do_not_campaign: 1,
  opted_out: 2,
  cooldown: 0,
  not_on_whatsapp: 0,
  blocked: 3,
  first_contacts: 6,
  per_day: 30,
  days: 1,
  warnings: ['MOSTLY_STRANGERS'],
  sample: [{ phone: '919876543210', name: 'Asha Rao', text: 'Hi Asha Rao, join our walk' }],
  ...over,
});

const FOREVER = { maxUsageCount: Number.POSITIVE_INFINITY };
const ALWAYS = () => true;

export const facetsMock = (): MockedResponse => ({
  request: { query: WA_LEAD_FACETS },
  ...FOREVER,
  result: { data: { waLeadFacets: { __typename: 'WaLeadFacets', ...leadFacets } } },
});

export const listsMock = (lists: WaLeadListRow[] = [manualList, smartList]): MockedResponse => ({
  request: { query: WA_LEAD_LISTS },
  ...FOREVER,
  result: { data: { waLeadLists: lists.map((list) => ({ __typename: 'WaLeadList', ...list })) } },
});

/** The number's health, which decides whether a bulk send may start. */
export const opsMock = (health = 'OK'): MockedResponse => ({
  request: { query: WA_OPS_STATUS, variables: ALWAYS },
  ...FOREVER,
  result: {
    data: {
      waSafety: {
        __typename: 'WaSafety',
        daily_limit: 60,
        hourly_limit: 15,
        new_contacts_daily_limit: 30,
        min_gap_seconds: 45,
        max_gap_seconds: 120,
        send_from: '09:00',
        send_until: '20:00',
        cooldown_days: 7,
        max_consecutive_failures: 5,
        check_numbers: true,
        opt_out_keywords: ['stop'],
        opt_out_footer: 'Reply STOP to opt out',
        auto_pause: true,
        sync_messages: true,
        sent_today: 0,
        sent_last_hour: 0,
        new_contacts_today: 0,
        consecutive_failures: 0,
        next_send_at: null,
        health,
        reasons: health === 'STOP' ? ['RESTRICTED'] : [],
      },
      waLogSummary: { __typename: 'WaLogSummary', open_errors: 0, open_warnings: 0, last_error_at: null },
    },
  },
});
