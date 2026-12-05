import type { MockedResponse } from '@apollo/client/testing';
import type { CrmLeadFunnelInput } from '@duncit/gql-types';
import { CRM_LEAD_CONFIG } from '@/api/crm.gql';
import { CRM_ASSIGNABLE_USERS } from '@/api/crmUsers.gql';
import { LEAD_FUNNEL, LEAD_FUNNEL_INSIGHTS, type FunnelInsight, type FunnelStage, type LeadFunnel } from '@/api/leadStages.gql';

const stage = (over: Partial<FunnelStage> & Pick<FunnelStage, 'name'>): FunnelStage => ({
  __typename: 'CrmLeadFunnelStage',
  tone: 'PRIMARY',
  phase: 'SALES',
  probability: 50,
  current: 0,
  reached: 0,
  conversion_from_previous: null,
  drop_off: 0,
  lost_here: 0,
  stale: 0,
  avg_days_in_stage: null,
  ...over,
});

/** A host-lead funnel: 120 leads in, 18 won, a bottleneck at Proposal. */
export const funnelFixture = (over: Partial<LeadFunnel> = {}): LeadFunnel => ({
  __typename: 'CrmLeadFunnel',
  stages: [
    stage({ name: 'New', tone: 'INFO', phase: 'MARKETING', probability: 10, current: 30, reached: 120, drop_off: 20, stale: 4, avg_days_in_stage: 2.26 }),
    stage({ name: 'Contacted', tone: 'ACCENT', phase: 'MARKETING', probability: 25, current: 25, reached: 90, conversion_from_previous: 0.75, drop_off: 30 }),
    stage({ name: 'Proposal', tone: 'WARNING', probability: 60, current: 12, reached: 40, conversion_from_previous: 0.444, drop_off: 22, lost_here: 7 }),
    stage({ name: 'Won', tone: 'SUCCESS', probability: 100, current: 18, reached: 18, conversion_from_previous: 0.45 }),
  ],
  lost: [{ __typename: 'CrmLeadFunnelLost', name: 'Not interested', tone: 'ERROR', count: 35 }],
  totals: {
    __typename: 'CrmLeadFunnelTotals',
    leads: 120,
    open: 67,
    won: 18,
    lost: 35,
    unstaged: 0,
    stale: 4,
    win_rate: 0.3396,
    conversion_rate: 0.15,
    expected_wins: 21.35,
    avg_days_to_win: 11.6,
  },
  bottleneck: 'Proposal',
  by_type: [
    { __typename: 'CrmLeadFunnelTypeSummary', entity_type: 'HOST_LEAD', leads: 80, won: 12, conversion_rate: 0.15 },
    { __typename: 'CrmLeadFunnelTypeSummary', entity_type: 'VENUE_LEAD', leads: 40, won: 6, conversion_rate: null },
  ],
  truncated: false,
  generated_at: '2026-12-05T09:30:00.000Z',
  ...over,
});

export const emptyFunnel = (): LeadFunnel =>
  funnelFixture({
    stages: [],
    lost: [],
    by_type: [],
    bottleneck: null,
    totals: { ...funnelFixture().totals, leads: 0, open: 0, won: 0, lost: 0, stale: 0, win_rate: null, conversion_rate: null, expected_wins: 0, avg_days_to_win: null },
  });

export const funnelMock = (input: CrmLeadFunnelInput, data: LeadFunnel, maxUsageCount = 1): MockedResponse => ({
  request: { query: LEAD_FUNNEL, variables: { input } },
  result: { data: { crmLeadFunnel: data } },
  maxUsageCount,
});

export const insightFixture = (over: Partial<FunnelInsight> = {}): FunnelInsight => ({
  __typename: 'CrmLeadFunnelInsight',
  summary: 'Most leads stall between Contacted and Proposal.',
  bottleneck: 'Proposal',
  actions: [
    { __typename: 'CrmLeadFunnelAction', title: 'Send proposals within two days', detail: 'Leads wait nine days on average.', stage: 'Proposal', priority: 'HIGH' },
    { __typename: 'CrmLeadFunnelAction', title: 'Call stale new leads', detail: 'Four leads are past their limit.', stage: 'New', priority: 'LOW' },
  ],
  risks: ['Seven leads were lost at Proposal this month.'],
  generated_at: '2026-12-05T09:31:00.000Z',
  ...over,
});

export const insightsMock = (input: CrmLeadFunnelInput, result: MockedResponse['result']): MockedResponse => ({
  request: { query: LEAD_FUNNEL_INSIGHTS, variables: { input } },
  result,
});

/** The filters' option lists: lead sources from crmLeadConfig and the CRM team. */
export const optionMocks = (): MockedResponse[] => [
  {
    request: { query: CRM_LEAD_CONFIG },
    maxUsageCount: Number.POSITIVE_INFINITY,
    result: {
      data: {
        crmLeadConfig: {
          venue_types: [], space_types: [], venue_event_suitability: [], week_days: [], booking_notices: [],
          pricing_models: [], amenities: [], lead_sources: ['Instagram', 'Referral'], venue_lead_statuses: [], host_lead_statuses: [],
          ecomm_lead_statuses: [], creator_lead_statuses: [], community_lead_statuses: [],
          priorities: [], host_types: [], host_interests: [], audience_sizes: [], frequencies: [], revenue_models: [],
          host_intent_scores: [], services_offered_options: [], venue_services_offered_options: [], host_services_offered_options: [],
          creator_platforms: [], collaboration_types: [], community_types: [], community_platforms: [],
        },
      },
    },
  },
  {
    request: { query: CRM_ASSIGNABLE_USERS, variables: { search: null, limit: 50 } },
    maxUsageCount: Number.POSITIVE_INFINITY,
    result: {
      data: {
        crmAssignableUsers: [
          { __typename: 'CrmStaffUser', id: 'u-asha', name: 'Asha', email: 'asha@duncit.com', roles: [], is_staff: true },
          { __typename: 'CrmStaffUser', id: 'u-ravi', name: '', email: 'ravi@duncit.com', roles: [], is_staff: true },
          { __typename: 'CrmStaffUser', id: 'u-unnamed', name: '', email: null, roles: [], is_staff: true },
        ],
      },
    },
  },
];
