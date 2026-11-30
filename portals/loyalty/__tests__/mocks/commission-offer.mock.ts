import type { MockedResponse } from '@apollo/client/testing';
import { GraphQLError, type DocumentNode } from 'graphql';
import {
  COMMISSION_OFFER,
  COMMISSION_OFFER_CANDIDATES,
  COMMISSION_OFFER_CURRENCY,
  COMMISSION_OFFER_GROUPS,
  COMMISSION_OFFER_STATS,
  type CommissionOffer,
  type CommissionOfferStats,
  type OfferCandidate,
  type OfferMember,
  type OfferUsage,
} from '../../src/pages/commission-offers/queries';

/** Commission offer mocks for the Loyalty console. */

export const makeOffer = (over: Partial<CommissionOffer> = {}) => ({
  __typename: 'CommissionOffer' as const,
  id: 'off-1',
  name: 'Diwali zero commission',
  description: 'Thank you',
  status: 'DRAFT' as CommissionOffer['status'],
  state: 'DRAFT' as CommissionOffer['state'],
  discount_pct: 100,
  components: ['PLATFORM_FEE', 'HOST_COMMISSION'] as CommissionOffer['components'],
  pods_per_member: 5,
  starts_at: '2030-12-01T00:00:00.000Z',
  ends_at: '2030-12-31T18:00:00.000Z',
  notify_email: true,
  notify_whatsapp: true,
  published_at: null,
  members_count: 2,
  members_used_count: 1,
  pods_count: 3,
  waived_total: 1250.5,
  created_at: '2030-11-01T10:00:00.000Z',
  updated_at: '2030-11-02T10:00:00.000Z',
  ...over,
});

export const makeMember = (over: Partial<OfferMember> = {}) => ({
  __typename: 'CommissionOfferMember' as const,
  id: 'mem-1',
  kind: 'HOST' as const,
  user_id: 'u1',
  name: 'Asha Host',
  email: 'asha@x.com',
  venue_id: null,
  venue_name: '',
  status: 'ACTIVE' as const,
  pods_used: 1,
  pods_limit: 5,
  email_state: 'SENT' as const,
  whatsapp_state: 'FAILED' as const,
  in_app_state: 'SENT' as const,
  message_error: 'Campaign does not exist',
  messaged_at: null,
  added_at: '2030-11-02T10:00:00.000Z',
  ...over,
});

export const makeUsage = (over: Partial<OfferUsage> = {}) => ({
  __typename: 'CommissionOfferUsage' as const,
  id: 'use-1',
  offer_id: 'off-1',
  offer_name: 'Diwali zero commission',
  kind: 'HOST' as const,
  user_id: 'u1',
  name: 'Asha Host',
  venue_name: '',
  pod_id: 'pod-1',
  pod_title: 'Sunset Pod',
  discount_pct: 100,
  status: 'REDEEMED' as const,
  reserved_at: '2030-12-02T10:00:00.000Z',
  settled_at: '2030-12-05T10:00:00.000Z',
  pod_revenue: 1000,
  host_receives: 847.46,
  venue_receives: 0,
  waived_club_admin: 20,
  waived_duncit: 140,
  ...over,
});

export const makeStats = (over: Partial<CommissionOfferStats> = {}) => ({
  __typename: 'CommissionOfferStats' as const,
  currency_symbol: '₹',
  offers_total: 2,
  offers_running: 1,
  hosts_invited: 8,
  venues_invited: 2,
  members_invited: 10,
  members_used: 4,
  adoption_pct: 40,
  pods_total: 6,
  pods_in_progress: 2,
  pods_settled: 4,
  pods_released: 1,
  free_pods: 5,
  free_members: 3,
  reduced_pods: 1,
  reduced_members: 1,
  pod_revenue: 50000,
  host_earned: 38000,
  venue_earned: 4000,
  waived_duncit: 6400,
  waived_platform_fee: 2400,
  waived_host_commission: 4000,
  waived_venue_commission: -10,
  waived_club_admin: 900,
  messages: { __typename: 'CommissionOfferMessageStats' as const, email_sent: 9, email_failed: 1, whatsapp_sent: 7, whatsapp_failed: 2 },
  monthly: [
    { __typename: 'CommissionOfferMonth' as const, month: '2030-11', pods: 0, waived: 0 },
    { __typename: 'CommissionOfferMonth' as const, month: '2030-12', pods: 6, waived: 6400 },
  ],
  campaigns: [
    {
      __typename: 'CommissionOfferCampaignStats' as const,
      offer_id: 'off-1',
      name: 'Diwali zero commission',
      state: 'RUNNING' as const,
      discount_pct: 100,
      members: 10,
      members_used: 4,
      adoption_pct: 40,
      pods: 6,
      waived: 6400,
    },
  ],
  top_members: [
    { __typename: 'CommissionOfferTopMember' as const, kind: 'HOST' as const, user_id: 'u1', name: 'Asha Host', venue_name: '', pods: 4, waived: 5000 },
    { __typename: 'CommissionOfferTopMember' as const, kind: 'VENUE' as const, user_id: 'u2', name: 'Owner', venue_name: 'Arena', pods: 2, waived: 1400 },
  ],
  ...over,
});

export const offerMock = (offer = makeOffer()): MockedResponse => ({
  request: { query: COMMISSION_OFFER, variables: { id: offer.id } },
  result: { data: { commissionOffer: offer } },
  maxUsageCount: 10,
});

export const offerMissingMock = (id: string): MockedResponse => ({
  request: { query: COMMISSION_OFFER, variables: { id } },
  result: { errors: [new GraphQLError('Commission offer not found', { extensions: { code: 'NOT_FOUND' } })] },
});

export const offerStatsMock = (variables: Record<string, unknown>, stats = makeStats()): MockedResponse => ({
  request: { query: COMMISSION_OFFER_STATS, variables },
  result: { data: { commissionOfferStats: stats } },
  maxUsageCount: 10,
});

export const offerCurrencyMock = (): MockedResponse => ({
  request: { query: COMMISSION_OFFER_CURRENCY },
  result: { data: { publicFinanceSettings: { __typename: 'PublicFinanceSettings', currency_symbol: '₹' } } },
  maxUsageCount: 10,
});

export const offerGroupsMock = (): MockedResponse => ({
  request: { query: COMMISSION_OFFER_GROUPS },
  result: {
    data: {
      commissionOfferGroups: {
        __typename: 'CommissionOfferGroups',
        groups: [
          { __typename: 'CommissionOfferGroupCount', group: 'ALL_HOSTS', count: 12 },
          { __typename: 'CommissionOfferGroupCount', group: 'ALL_VENUES', count: 3 },
        ],
        audience_lists: [{ __typename: 'CommissionOfferAudienceList', id: 'list-1', name: 'VIP', count: 40 }],
      },
    },
  },
  maxUsageCount: 10,
});

export const candidatesMock = (variables: Record<string, unknown>, rows: Partial<OfferCandidate>[]): MockedResponse => ({
  request: { query: COMMISSION_OFFER_CANDIDATES, variables },
  result: {
    data: {
      commissionOfferCandidates: rows.map((row) => ({
        __typename: 'CommissionOfferCandidate',
        id: 'u9',
        kind: 'HOST',
        name: 'Ravi',
        detail: 'ravi@x.com',
        already_added: false,
        ...row,
      })),
    },
  },
  maxUsageCount: 10,
});

/** A write that works, or the server's refusal when `error` is given. */
export const writeMock = (query: DocumentNode, variables: Record<string, unknown>, data: Record<string, unknown>, error?: string): MockedResponse => ({
  request: { query, variables },
  result: error ? { errors: [new GraphQLError(error)] } : { data },
});
