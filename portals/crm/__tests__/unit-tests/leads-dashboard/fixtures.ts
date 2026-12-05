import type { MockedResponse } from '@apollo/client/testing';
import type { CrmLeadsDashboardInput } from '@duncit/gql-types';
import { LEADS_DASHBOARD, type LeadsDashboard } from '@/api/leadsDashboard.gql';

const slice = (key: string, count: number) => ({ __typename: 'CrmLeadsDashboardSlice' as const, key, count });
const typeCount = (entity_type: 'VENUE_LEAD' | 'HOST_LEAD', count: number) => ({ __typename: 'CrmLeadsDashboardTypeCount' as const, entity_type, count });

/** Venue and host leads (40 of them) plus 6 WhatsApp leads, over two weeks. */
export const dashboardFixture = (over: Partial<LeadsDashboard> = {}): LeadsDashboard => ({
  __typename: 'CrmLeadsDashboard',
  entity_type: null,
  grand_total: 46,
  totals: {
    __typename: 'CrmLeadsDashboardTotals',
    total: 40,
    open: 28,
    won: 8,
    lost: 4,
    conversion_rate: 0.2,
    win_rate: 0.6667,
    unassigned: 5,
    high_priority: 7,
    overdue_follow_ups: 3,
    scored: 30,
    qualified: 12,
    avg_quality_score: 54.3,
  },
  whatsapp: {
    __typename: 'CrmLeadsDashboardWhatsapp',
    total: 6,
    replied: 2,
    converted: 1,
    not_interested: 1,
    by_stage: [slice('NEW', 3), slice('REPLIED', 1), slice('CONVERTED', 1), slice('NOT_INTERESTED', 1)],
  },
  by_type: [
    { __typename: 'CrmLeadsDashboardType', entity_type: 'VENUE_LEAD', total: 25, open: 18, won: 5, lost: 2, conversion_rate: 0.2, avg_quality_score: 61.5 },
    { __typename: 'CrmLeadsDashboardType', entity_type: 'HOST_LEAD', total: 15, open: 10, won: 3, lost: 2, conversion_rate: null, avg_quality_score: null },
  ],
  trend_bucket: 'WEEK',
  trend: [
    { __typename: 'CrmLeadsDashboardPoint', period: '2026-11-23', total: 18, won: 3, by_type: [typeCount('VENUE_LEAD', 10), typeCount('HOST_LEAD', 8)] },
    { __typename: 'CrmLeadsDashboardPoint', period: '2026-11-30', total: 22, won: 5, by_type: [typeCount('VENUE_LEAD', 15), typeCount('HOST_LEAD', 7)] },
  ],
  stages: [
    { __typename: 'CrmLeadsDashboardStage', name: 'New', tone: 'INFO', outcome: 'OPEN', count: 20 },
    { __typename: 'CrmLeadsDashboardStage', name: 'Won', tone: 'SUCCESS', outcome: 'WON', count: 8 },
  ],
  priorities: [slice('High', 7), slice('Medium', 20), slice('__none', 13)],
  sources: [slice('Instagram', 22), slice('__other', 18)],
  cities: [slice('Pune', 30), slice('__none', 10)],
  quality_bands: [slice('B4', 6), slice('B0', 4), slice('UNSCORED', 10)],
  follow_ups: [slice('OVERDUE', 3), slice('TODAY', 2), slice('UPCOMING', 9), slice('NONE', 14)],
  ages: [slice('D0_7', 12), slice('D8_30', 16)],
  contact: { __typename: 'CrmLeadsDashboardContact', with_phone: 30, with_email: 10, with_instagram: 20, with_website: 0 },
  owners: [{ __typename: 'CrmLeadsDashboardOwner', owner_id: 'u-asha', name: 'Asha Rao', total: 20, open: 14, won: 4, overdue: 2 }],
  generated_at: '2026-12-05T09:30:00.000Z',
  ...over,
});

/** No lead under the filters: every count zero, the lists empty. */
export const emptyDashboard = (): LeadsDashboard =>
  dashboardFixture({
    grand_total: 0,
    totals: { ...dashboardFixture().totals, total: 0, open: 0, won: 0, lost: 0, conversion_rate: null, win_rate: null, avg_quality_score: null },
    whatsapp: null,
    by_type: [],
    trend: [],
    stages: [],
    owners: [],
  });

export const dashboardMock = (input: CrmLeadsDashboardInput, data: LeadsDashboard, maxUsageCount = 1): MockedResponse => ({
  request: { query: LEADS_DASHBOARD, variables: { input } },
  result: { data: { crmLeadsDashboard: data } },
  maxUsageCount,
});
