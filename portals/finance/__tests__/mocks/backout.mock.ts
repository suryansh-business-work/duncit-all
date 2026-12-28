import type { MockedResponse } from '@apollo/client/testing';
import type { BackoutRefundRequest } from '@duncit/gql-types';
import {
  BACKOUT_FINANCE_SETTINGS,
  BACKOUT_REFUND_DETAIL,
  PROCESS_BACKOUT_REFUND,
} from '../../src/pages/finance/backout-refund-page/queries';

/**
 * Backout-refund mocks. Table rows feed the stubbed `@duncit/table` via
 * `tableControls` (not Apollo); the detail + settings + mutation objects flow
 * through `MockedProvider` and carry `__typename` on every nested node.
 */
interface PodRowMock {
  __typename?: 'Pod';
  pod_title: string | null;
  pod_type: string;
}

export type BackoutRowMock = { __typename?: 'BackoutRefundRequest' } & Pick<
  BackoutRefundRequest,
  | 'id'
  | 'backout_no'
  | 'user_name'
  | 'user_email'
  | 'backout_status'
  | 'replacement_confirmed'
  | 'backed_out_at'
  | 'joined_at'
  | 'payment_id'
  | 'payment_amount'
  | 'deduction_pct'
  | 'refund_amount'
  | 'refund_processed_at'
  | 'refund_due_at'
  | 'refund_status'
  | 'coins_paid'
  | 'coins_refunded'
  | 'payment_gateway'
  | 'coins_earned_share'
  | 'coins_to_revoke'
  | 'coins_revoked'
  | 'cash_refund_processed_at'
  | 'coins_refund_processed_at'
  | 'earn_revoke_processed_at'
  | 'refund_parts'
  | 'pending_refund_parts'
> & { pod: PodRowMock | null };

/** A refund-eligible request: replacement booked the seat (Spot Filled). */
export const makeBackoutRow = (over: Partial<BackoutRowMock> = {}): BackoutRowMock => ({
  __typename: 'BackoutRefundRequest',
  id: 'b1',
  backout_no: 'DUN-BKO-000001',
  user_name: 'Riya',
  user_email: 'riya@x.com',
  backout_status: 'SPOT_FILLED',
  replacement_confirmed: true,
  pod: { __typename: 'Pod', pod_title: 'Yoga', pod_type: 'PHYSICAL' },
  backed_out_at: '2024-01-01T10:00:00Z',
  joined_at: '2024-01-01T09:00:00Z',
  payment_id: 'pay_1',
  payment_amount: 1000,
  deduction_pct: 10,
  refund_amount: 900,
  refund_processed_at: null,
  refund_due_at: '2024-01-09T10:00:00Z',
  refund_status: 'PENDING',
  coins_paid: 0,
  coins_refunded: 0,
  payment_gateway: 'RAZORPAY',
  coins_earned_share: 0,
  coins_to_revoke: 0,
  coins_revoked: 0,
  cash_refund_processed_at: null,
  coins_refund_processed_at: null,
  earn_revoke_processed_at: null,
  refund_parts: ['CASH'],
  pending_refund_parts: ['CASH'],
  ...over,
});

/** An anonymous, still-in-process row: no name/email/pod, no refund action. */
export const makeAnonymousBackoutRow = (): BackoutRowMock =>
  makeBackoutRow({
    id: 'b2',
    backout_no: 'DUN-BKO-000002',
    user_name: null,
    user_email: null,
    backout_status: 'IN_PROCESS',
    replacement_confirmed: false,
    pod: null,
    backed_out_at: null,
    joined_at: 'bad-date',
    payment_id: null,
    payment_amount: null,
    deduction_pct: 0,
    refund_amount: null,
    refund_status: 'NONE',
  });

const publicSettings = (over: { currency_symbol?: string; default_backout_deduction_pct?: number } = {}) => ({
  __typename: 'PublicFinanceSettings' as const,
  currency_symbol: over.currency_symbol ?? '₹',
  default_backout_deduction_pct: over.default_backout_deduction_pct ?? 10,
});

export const backoutFinanceSettingsMock = (): MockedResponse => ({
  request: { query: BACKOUT_FINANCE_SETTINGS },
  result: { data: { publicFinanceSettings: publicSettings() } },
  maxUsageCount: 20,
});

export const backoutFinanceSettingsErrorMock = (): MockedResponse => ({
  request: { query: BACKOUT_FINANCE_SETTINGS },
  error: new Error('load fail'),
});

/** processBackoutRefund success for the CASH part — echoes the (now fully
 * processed) row, so the dialog closes. */
export const processBackoutRefundMock = (id = 'b1'): MockedResponse => ({
  request: { query: PROCESS_BACKOUT_REFUND, variables: { id, part: 'CASH' } },
  result: {
    data: {
      processBackoutRefund: {
        ...makeBackoutRow({
          id,
          refund_processed_at: '2024-01-03T10:00:00Z',
          cash_refund_processed_at: '2024-01-03T10:00:00Z',
          pending_refund_parts: [],
          refund_status: 'PROCESSED',
        }),
        status: 'BACKED_OUT',
        pod_id: 'POD-1',
        user_id: 'u1',
        attempt_no: 1,
        backout_attempts_used: 1,
        max_backout_attempts: 3,
        payment_currency: 'INR',
        payment_status: 'REFUNDED',
        created_at: '2024-01-02T09:00:00Z',
        pod: {
          __typename: 'Pod',
          id: 'pod-doc-1',
          pod_id: 'POD-1',
          pod_title: 'Yoga',
          pod_date_time: '2024-01-05T09:00:00Z',
          pod_type: 'PHYSICAL',
        },
      },
    },
  },
});

export const processBackoutRefundErrorMock = (id = 'b1'): MockedResponse => ({
  request: { query: PROCESS_BACKOUT_REFUND, variables: { id, part: 'CASH' } },
  error: new Error('This Backout request has already been refunded'),
});

/* ---- Detail ---- */

interface DetailMediaMock {
  __typename?: 'PodMedia';
  url: string;
  type: string;
}

interface DetailClubMock {
  __typename?: 'Club';
  id: string;
  club_id: string;
  club_name: string;
  club_description: string | null;
}

interface DetailPodMock {
  __typename?: 'Pod';
  id: string;
  pod_id: string;
  pod_title: string | null;
  pod_date_time: string;
  pod_end_date_time: string | null;
  pod_amount: number;
  pod_type: string;
  no_of_spots: number;
  club_slug: string | null;
  venue_id: string | null;
  completed_at: string | null;
  is_deleted: boolean;
  host_names: string[];
  pod_images_and_videos: DetailMediaMock[];
  club: DetailClubMock | null;
}

interface DetailEventMock {
  __typename?: 'BackoutEvent';
  status: string;
  backout_count: number;
  at: string;
}

/**
 * The booking behind the request, in the shape the shared timeline reads.
 *
 * The detail page stopped drawing this request's own flat event strip and now
 * renders `PodParticipationTimeline` over the WHOLE booking, so a Finance
 * reader and a member on Pod History see one story. A mock without this field
 * leaves the page on its "no longer on file" branch, which is not what these
 * suites are about.
 */
interface DetailBackoutMock {
  __typename?: 'PodBackoutRequest';
  backout_no: string;
  status: string;
  attempt_no: number;
  seats: number;
  seats_before: number;
  refund_amount: number | null;
  coins_refunded: number | null;
  refund_status: string | null;
  deduction_pct: number;
  refund_processed_at: string | null;
  created_at: string;
  events: { __typename?: 'PodBackoutEvent'; status: string; at: string }[];
}

interface DetailParticipationMock {
  __typename?: 'PodParticipation';
  joined_at: string | null;
  attended: boolean | null;
  attended_at: string | null;
  attendance_recorded: boolean | null;
  pod_cancelled_by: string | null;
  pod_cancelled_at: string | null;
  cancel_refund_status: string | null;
  backouts: DetailBackoutMock[];
}

interface DetailRequestMock {
  __typename?: 'BackoutRefundRequest';
  id: string;
  backout_no: string;
  pod_id: string;
  user_id: string;
  user_name: string | null;
  user_email: string | null;
  user_phone: string | null;
  status: string;
  backout_status: string;
  attempt_no: number;
  backout_attempts_used: number;
  max_backout_attempts: number;
  replacement_confirmed: boolean;
  replacement_user_id: string | null;
  replacement_user_name: string | null;
  replacement_user_email: string | null;
  joined_at: string;
  backed_out_at: string | null;
  refund_status: string;
  payment_id: string | null;
  payment_amount: number | null;
  payment_currency: string | null;
  payment_status: string | null;
  deduction_pct: number;
  refund_amount: number | null;
  coins_paid: number | null;
  coins_refunded: number | null;
  payment_gateway: string | null;
  coins_earned_share: number;
  coins_to_revoke: number;
  coins_revoked: number;
  cash_refund_processed_at: string | null;
  coins_refund_processed_at: string | null;
  earn_revoke_processed_at: string | null;
  refund_parts: string[];
  pending_refund_parts: string[];
  refund_processed_at: string | null;
  refund_due_at: string | null;
  events: DetailEventMock[];
  participation: DetailParticipationMock | null;
  created_at: string;
  pod: DetailPodMock | null;
}

const makeDetailPod = (over: Partial<DetailPodMock> = {}): DetailPodMock => ({
  __typename: 'Pod',
  id: 'pod-doc-1',
  pod_id: 'POD-1',
  pod_title: 'Yoga',
  pod_date_time: '2024-01-05T09:00:00Z',
  pod_end_date_time: '2024-01-05T11:00:00Z',
  pod_amount: 1000,
  pod_type: 'PHYSICAL',
  no_of_spots: 10,
  club_slug: 'yoga-club',
  venue_id: 'v1',
  completed_at: null,
  is_deleted: false,
  host_names: ['Asha', 'Ravi'],
  pod_images_and_videos: [{ __typename: 'PodMedia', url: 'https://img/pic.jpg', type: 'IMAGE' }],
  club: { __typename: 'Club', id: 'c1', club_id: 'CLUB-1', club_name: 'Yoga Club', club_description: 'desc' },
  ...over,
});

export const makeBackoutDetail = (over: Partial<DetailRequestMock> = {}): DetailRequestMock => ({
  __typename: 'BackoutRefundRequest',
  id: 'b1',
  backout_no: 'DUN-BKO-000001',
  pod_id: 'POD-1',
  user_id: 'u1',
  user_name: 'Riya',
  user_email: 'riya@x.com',
  user_phone: '+91 9876543210',
  status: 'BACKED_OUT',
  backout_status: 'SPOT_FILLED',
  attempt_no: 1,
  backout_attempts_used: 1,
  max_backout_attempts: 3,
  replacement_confirmed: true,
  replacement_user_id: 'u2',
  replacement_user_name: 'Priya',
  replacement_user_email: 'priya@x.com',
  joined_at: '2024-01-01T09:00:00Z',
  backed_out_at: '2024-01-02T09:00:00Z',
  refund_status: 'PENDING',
  payment_id: 'pay_1',
  payment_amount: 1000,
  payment_currency: 'INR',
  payment_status: 'PAID',
  deduction_pct: 10,
  refund_amount: 900,
  coins_paid: 0,
  coins_refunded: 0,
  payment_gateway: 'RAZORPAY',
  coins_earned_share: 0,
  coins_to_revoke: 0,
  coins_revoked: 0,
  cash_refund_processed_at: null,
  coins_refund_processed_at: null,
  earn_revoke_processed_at: null,
  refund_parts: ['CASH'],
  pending_refund_parts: ['CASH'],
  refund_processed_at: null,
  refund_due_at: '2024-01-09T10:00:00Z',
  events: [
    { __typename: 'BackoutEvent', status: 'IN_PROCESS', backout_count: 1, at: '2024-01-02T09:00:00Z' },
    { __typename: 'BackoutEvent', status: 'SPOT_FILLED', backout_count: 1, at: '2024-01-03T09:00:00Z' },
  ],
  participation: makeDetailParticipation(),
  created_at: '2024-01-02T09:00:00Z',
  pod: makeDetailPod(),
  ...over,
});

/** One seat joined, backed out once, and the spot filled — the canonical row. */
export const makeDetailParticipation = (
  over: Partial<DetailParticipationMock> = {},
): DetailParticipationMock => ({
  __typename: 'PodParticipation',
  joined_at: '2024-01-01T09:00:00Z',
  attended: false,
  attended_at: null,
  attendance_recorded: false,
  pod_cancelled_by: null,
  pod_cancelled_at: null,
  cancel_refund_status: null,
  backouts: [
    {
      __typename: 'PodBackoutRequest',
      backout_no: 'DUN-BKO-000001',
      status: 'SPOT_FILLED',
      attempt_no: 1,
      seats: 1,
      seats_before: 1,
      refund_amount: 900,
      coins_refunded: 0,
      refund_status: 'PENDING',
      deduction_pct: 10,
      refund_processed_at: null,
      created_at: '2024-01-02T09:00:00Z',
      events: [
        { __typename: 'PodBackoutEvent', status: 'IN_PROCESS', at: '2024-01-02T09:00:00Z' },
        { __typename: 'PodBackoutEvent', status: 'SPOT_FILLED', at: '2024-01-03T09:00:00Z' },
      ],
    },
  ],
  ...over,
});

export { makeDetailPod };

export const backoutDetailMock = (
  request: DetailRequestMock | null = makeBackoutDetail(),
  id = 'b1',
): MockedResponse => ({
  request: { query: BACKOUT_REFUND_DETAIL, variables: { id } },
  result: {
    data: {
      backoutRefundRequest: request,
      publicFinanceSettings: publicSettings(),
    },
  },
  maxUsageCount: 20,
});

export const backoutDetailLoadingMock = (id = 'b1'): MockedResponse => ({
  request: { query: BACKOUT_REFUND_DETAIL, variables: { id } },
  result: {
    data: { backoutRefundRequest: makeBackoutDetail(), publicFinanceSettings: publicSettings() },
  },
  delay: 60_000,
});
