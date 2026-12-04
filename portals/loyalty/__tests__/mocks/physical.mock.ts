import type { MockedResponse } from '@apollo/client/testing';
import { GraphQLError } from 'graphql';
import {
  GENERATE_PHYSICAL_CARDS,
  PHYSICAL_BATCH,
  PHYSICAL_BATCH_PASSCODES,
  PHYSICAL_CARD_DETAIL,
  PHYSICAL_CARD_PASSCODE,
  PHYSICAL_POLICY,
  PHYSICAL_STATS,
  VOID_PHYSICAL_CARD,
  type PhysicalBatchRow,
  type PhysicalCardDetail,
  type PhysicalCardRow,
  type PhysicalEventRow,
  type PhysicalPasscodeRow,
  type PhysicalPolicy,
  type PhysicalStats,
} from '../../src/pages/gift-cards/physical/queries';

/**
 * Loyalty > Physical Gift Cards mocks: stats, batch, card detail, passcode and
 * policy reads plus the generate / void writes through Apollo; the three list
 * tables reach the stubbed table through `tableControls`, so their rows are
 * plain factories.
 */

export const makePhysicalCard = (over: Partial<PhysicalCardRow> = {}): PhysicalCardRow => ({
  id: 'pc-1',
  card_number: '481203957',
  passcode_last4: '4821',
  coins: 500,
  status: 'ACTIVE',
  batch_id: 'pb-1',
  batch_label: 'Diwali 2026',
  assigned_user_id: 'u-1',
  assigned_user_name: 'Asha Rao',
  assigned_user_email: 'asha@duncit.com',
  redeemed_by_user_id: null,
  redeemer_name: '',
  redeemer_email: '',
  redeemed_at: null,
  expires_at: '2099-12-31T18:29:59.000Z',
  created_at: '2026-10-01T10:00:00.000Z',
  created_by_name: 'Neha Ops',
  voided_at: null,
  voided_by_name: '',
  void_reason: '',
  ...over,
});

export const makePhysicalBatch = (over: Partial<PhysicalBatchRow> = {}): PhysicalBatchRow => ({
  id: 'pb-1',
  label: 'Diwali 2026',
  coins: 500,
  quantity: 1200,
  total_coins: 600000,
  assigned: false,
  expires_at: '2099-12-31T18:29:59.000Z',
  created_at: '2026-10-01T10:00:00.000Z',
  created_by_name: 'Neha Ops',
  created_by_email: 'neha@duncit.com',
  redeemed_count: 300,
  redeemed_coins: 150000,
  voided_count: 4,
  ...over,
});

export const makePhysicalEvent = (over: Partial<PhysicalEventRow> = {}): PhysicalEventRow => ({
  id: 'pe-1',
  card_id: 'pc-1',
  card_number: '481203957',
  batch_id: 'pb-1',
  batch_label: 'Diwali 2026',
  type: 'GENERATED',
  coins: 500,
  note: '',
  actor_user_id: 'u-9',
  actor_name: 'Neha Ops',
  actor_email: 'neha@duncit.com',
  created_at: '2026-10-01T10:00:00.000Z',
  ...over,
});

export const makePhysicalStats = (over: Partial<PhysicalStats> = {}) => ({
  __typename: 'PhysicalGiftCardAdminStats' as const,
  generated_count: 1200,
  generated_coins: 600000,
  redeemed_count: 300,
  redeemed_coins: 150000,
  outstanding_count: 880,
  outstanding_coins: 440000,
  expired_count: 16,
  expired_coins: 8000,
  voided_count: 4,
  voided_coins: 2000,
  mapped_count: 350,
  batch_count: 3,
  monthly: [
    { __typename: 'PhysicalGiftCardMonthBucket' as const, month: '2026-09', generated: 0, redeemed: 0 },
    { __typename: 'PhysicalGiftCardMonthBucket' as const, month: '2026-10', generated: 600000, redeemed: 150000 },
  ],
  ...over,
});

export const physicalStatsMock = (months: number, stats = makePhysicalStats()): MockedResponse => ({
  request: { query: PHYSICAL_STATS, variables: { months } },
  result: { data: { physicalGiftCardAdminStats: stats } },
  maxUsageCount: 10,
});

export const physicalStatsErrorMock = (months = 12): MockedResponse => ({
  request: { query: PHYSICAL_STATS, variables: { months } },
  error: new Error('stats down'),
  maxUsageCount: 10,
});

const typedBatch = (b: PhysicalBatchRow) => ({ __typename: 'PhysicalGiftCardBatch' as const, ...b });
const typedCard = (c: PhysicalCardRow) => ({ __typename: 'PhysicalGiftCardAdminCard' as const, ...c });
const typedEvent = (e: PhysicalEventRow) => ({ __typename: 'PhysicalGiftCardEvent' as const, ...e });

export const physicalBatchMock = (id: string, batch: PhysicalBatchRow | null = makePhysicalBatch()): MockedResponse => ({
  request: { query: PHYSICAL_BATCH, variables: { id } },
  result: { data: { physicalGiftCardBatch: batch ? typedBatch(batch) : null } },
  maxUsageCount: 10,
});

export const physicalBatchErrorMock = (id: string, code?: string): MockedResponse => ({
  request: { query: PHYSICAL_BATCH, variables: { id } },
  result: { errors: [new GraphQLError('batch read failed', { extensions: code ? { code } : {} })] },
});

export const makeCardDetail = (over: Partial<PhysicalCardDetail> = {}): PhysicalCardDetail => ({
  card: makePhysicalCard(),
  batch: makePhysicalBatch(),
  events: [makePhysicalEvent()],
  coin_credit: null,
  ...over,
});

export const physicalCardDetailMock = (id: string, detail: PhysicalCardDetail | null = makeCardDetail()): MockedResponse => ({
  request: { query: PHYSICAL_CARD_DETAIL, variables: { id } },
  result: {
    data: {
      physicalGiftCardAdminDetail: detail
        ? {
            __typename: 'PhysicalGiftCardAdminDetail',
            card: typedCard(detail.card),
            batch: detail.batch ? typedBatch(detail.batch) : null,
            events: detail.events.map(typedEvent),
            coin_credit: detail.coin_credit ? { __typename: 'CoinTransaction', ...detail.coin_credit } : null,
          }
        : null,
    },
  },
});

export const physicalCardDetailErrorMock = (id: string): MockedResponse => ({
  request: { query: PHYSICAL_CARD_DETAIL, variables: { id } },
  error: new Error('detail down'),
});

export const physicalPasscodeMock = (id: string, passcode: string | null | Error): MockedResponse =>
  passcode instanceof Error
    ? { request: { query: PHYSICAL_CARD_PASSCODE, variables: { id } }, error: passcode }
    : { request: { query: PHYSICAL_CARD_PASSCODE, variables: { id } }, result: { data: { physicalGiftCardPasscode: passcode } } };

export const makePasscodeRow = (over: Partial<PhysicalPasscodeRow> = {}) => ({
  __typename: 'PhysicalGiftCardPasscode' as const,
  card_number: '481203957',
  passcode: '1234567890124821',
  coins: 500,
  status: 'ACTIVE' as const,
  assigned_user_name: 'Asha Rao',
  assigned_user_email: 'asha@duncit.com',
  expires_at: '2099-12-31T18:29:59.000Z',
  ...over,
});

export const batchPasscodesMock = (batchId: string, rows: unknown[] | null | Error): MockedResponse =>
  rows instanceof Error
    ? { request: { query: PHYSICAL_BATCH_PASSCODES, variables: { batch_id: batchId } }, error: rows }
    : {
        request: { query: PHYSICAL_BATCH_PASSCODES, variables: { batch_id: batchId } },
        result: { data: { physicalGiftCardBatchPasscodes: rows } },
      };

export const makePolicy = (over: Partial<PhysicalPolicy> = {}) => ({
  __typename: 'PhysicalGiftCardPolicy' as const,
  max_coins_per_card: 5000,
  max_cards_per_batch: 2,
  validity_months: 12,
  ...over,
});

export const physicalPolicyMock = (policy = makePolicy()): MockedResponse => ({
  request: { query: PHYSICAL_POLICY },
  result: { data: { physicalGiftCardPolicy: policy } },
  maxUsageCount: 10,
});

export const physicalPolicyErrorMock = (): MockedResponse => ({
  request: { query: PHYSICAL_POLICY },
  error: new Error('policy down'),
});

type GenerateOutcome = { batch: PhysicalBatchRow | null } | { error: string } | { networkError: true };

export const generateCardsMock = (input: Record<string, unknown>, outcome: GenerateOutcome): MockedResponse => {
  const request = { query: GENERATE_PHYSICAL_CARDS, variables: { input } };
  if ('networkError' in outcome) return { request, error: new Error('') };
  if ('error' in outcome) return { request, result: { errors: [new GraphQLError(outcome.error)] } };
  return { request, result: { data: { generatePhysicalGiftCards: outcome.batch ? typedBatch(outcome.batch) : null } } };
};

export const voidCardMock = (id: string, reason: string, fail?: string): MockedResponse => ({
  request: { query: VOID_PHYSICAL_CARD, variables: { id, reason } },
  result: fail
    ? { errors: [new GraphQLError(fail)] }
    : { data: { voidPhysicalGiftCard: typedCard(makePhysicalCard({ status: 'VOID' })) } },
});
