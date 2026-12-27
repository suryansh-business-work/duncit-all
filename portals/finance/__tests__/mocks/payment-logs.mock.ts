import type { MockedResponse } from '@apollo/client/testing';
import type { Payment } from '@duncit/gql-types';
import {
  INVOICE_PDF,
  PAYMENT_LOGS_PDF,
  PAYMENT_TOTALS,
  PAYMENTS_TABLE,
  REFUND_PAYMENT,
  RELEASED_PAYOUTS,
  SHOP_PAYMENTS_TABLE,
} from '../../src/pages/finance/payment-logs-page/queries';

/**
 * Payment-logs mocks. The KPI cards come from `useQuery<any>(PAYMENT_TOTALS)`, which
 * the server rolls up; the table rows are fetched imperatively via
 * `client.query(PAYMENTS_TABLE)`; the invoice download and refund flow through
 * `client.query(INVOICE_PDF)` and `useMutation<any>(REFUND_PAYMENT)`. Rows are a
 * schema-synced `Pick` of `Payment`.
 *
 * The totals query used to be called `PAYMENTS` and to answer with the list
 * itself. When it became a server-side roll-up this file kept importing the old
 * name, which is `undefined` — and a MockedResponse whose `request.query` is
 * undefined throws Apollo's "Expecting a parsed GraphQL document" before a
 * single assertion runs, so all six suites here died on it.
 */
export type PaymentRowMock = { __typename?: 'Payment' } & Pick<
  Payment,
  | 'id'
  | 'payment_id'
  | 'invoice_no'
  | 'user_name'
  | 'user_email'
  | 'description'
  | 'subtotal'
  | 'platform_fee_amount'
  | 'gst_amount'
  | 'total'
  | 'currency_symbol'
  | 'status'
  | 'gateway'
  | 'gateway_ref'
  | 'refund_status'
  | 'needs_refund'
  | 'paid_at'
  | 'created_at'
>;

export const makePayment = (over: Partial<PaymentRowMock> = {}): PaymentRowMock => ({
  __typename: 'Payment',
  id: 'p1',
  payment_id: 'pay_1',
  invoice_no: 'INV-1',
  user_name: 'Riya',
  user_email: 'r@x.com',
  description: 'Pod',
  subtotal: 100,
  platform_fee_amount: 5,
  gst_amount: 15,
  total: 120,
  currency_symbol: '₹',
  status: 'SUCCESS',
  gateway: 'razorpay',
  gateway_ref: 'gw',
  refund_status: null,
  needs_refund: false,
  paid_at: '2024-01-01T00:00:00Z',
  created_at: '2024-01-01T00:00:00Z',
  ...over,
});

export const paymentSuccess = (): PaymentRowMock => makePayment();
export const paymentFailed = (): PaymentRowMock =>
  makePayment({ id: 'p2', payment_id: 'pay_2', user_name: 'Ravi', invoice_no: null, status: 'FAILED', paid_at: null });

/**
 * The four KPI cards, rolled up from the rows they describe rather than from
 * numbers typed by hand — a card that disagrees with the table under it is the
 * one thing this screen must never do.
 *
 * `null` stands for the query having answered nothing at all, which is the
 * page's empty-totals branch.
 */
const totalsOf = (payments: PaymentRowMock[] | null) =>
  payments && {
    __typename: 'PaymentTotals',
    count: payments.length,
    gross: payments.reduce((sum, p) => sum + p.total, 0),
    fee: payments.reduce((sum, p) => sum + p.platform_fee_amount, 0),
    gst: payments.reduce((sum, p) => sum + p.gst_amount, 0),
    // None of these rows carried a Smart Incentive.
    smart_incentive_total: 0,
  };

export const paymentTotalsMock = (payments: PaymentRowMock[] | null): MockedResponse => ({
  request: { query: PAYMENT_TOTALS, variables: () => true },
  result: { data: { paymentTotals: totalsOf(payments) } },
  maxUsageCount: 50,
});

/**
 * Answers ONLY the totals read narrowed to one status, so a card that follows
 * the table's status filter shows a different figure than the unfiltered one.
 * List it BEFORE `paymentTotalsMock`, whose matcher accepts anything.
 */
export const paymentTotalsForStatusMock = (status: string, payments: PaymentRowMock[]): MockedResponse => ({
  request: {
    query: PAYMENT_TOTALS,
    variables: (vars: Record<string, unknown>) => (vars.filter as { status?: string } | undefined)?.status === status,
  },
  result: { data: { paymentTotals: totalsOf(payments) } },
  maxUsageCount: 50,
});

export const paymentsTableMock = (rows: PaymentRowMock[]): MockedResponse => ({
  request: { query: PAYMENTS_TABLE, variables: () => true },
  result: { data: { paymentsTable: { __typename: 'PaymentTablePage', rows, total: rows.length } } },
  maxUsageCount: 50,
});

/** One shop's log, which reads its own table query (the shop is fixed by the server). */
export const shopPaymentsTableMock = (rows: PaymentRowMock[]): MockedResponse => ({
  request: { query: SHOP_PAYMENTS_TABLE, variables: () => true },
  result: { data: { shopPaymentsTable: { __typename: 'PaymentTablePage', rows, total: rows.length } } },
  maxUsageCount: 50,
});

/**
 * The Export PDF query. `onVariables` sees the variables the page sent, so a
 * test can prove the export asked for the table's CURRENT search, filters and
 * sort (and the shop) rather than just that it asked.
 */
export const paymentLogsPdfMock = (
  base64: string | null = 'JVBERi0=',
  over: { fail?: boolean; delay?: number; onVariables?: (variables: Record<string, unknown>) => void } = {},
): MockedResponse => ({
  request: {
    query: PAYMENT_LOGS_PDF,
    variables: (variables: Record<string, unknown>) => {
      over.onVariables?.(variables);
      return true;
    },
  },
  ...(over.delay ? { delay: over.delay } : {}),
  ...(over.fail
    ? { error: new Error('pdf export failed') }
    : { result: { data: { paymentLogsPdfBase64: base64 } } }),
  maxUsageCount: 20,
});

export const invoicePdfMock = (
  base64: string | null = 'aGVsbG8=',
  over: { fail?: boolean } = {},
): MockedResponse => ({
  request: { query: INVOICE_PDF, variables: () => true },
  ...(over.fail
    ? { error: new Error('pdf failed') }
    : { result: { data: { paymentInvoicePdfBase64: base64 } } }),
  maxUsageCount: 20,
});

/** What the refund dialog asks before the refund: the payouts the pod has already made. */
export const releasedPayoutsMock = (amounts: number[] | 'fail'): MockedResponse => ({
  request: { query: RELEASED_PAYOUTS, variables: () => true },
  ...(amounts === 'fail'
    ? { error: new Error('payout check failed') }
    : {
        result: {
          data: {
            paymentDetail: {
              __typename: 'PaymentDetail',
              released_payouts: amounts.map((amount, index) => ({ __typename: 'PaymentReleasedPayout', release_id: `rel${index}`, amount })),
            },
          },
        },
      }),
});

export const refundPaymentMock = (over: { fail?: boolean; delay?: number } = {}): MockedResponse => ({
  request: { query: REFUND_PAYMENT, variables: () => true },
  ...(over.delay ? { delay: over.delay } : {}),
  ...(over.fail
    ? { error: new Error('refund failed') }
    : { result: { data: { refundPayment: { __typename: 'Payment', id: 'p1', status: 'REFUNDED' } } } }),
  maxUsageCount: 20,
});
