import { GraphQLError } from 'graphql';
import { paymentService } from './payment.service';
import { assertNotMultiDateCheckout, multiDateCheckoutRetired } from './payment.multiDateRetired';
import { paymentDetailService } from './payment.detail.service';
import { paymentRefundService } from './payment.refund.service';
import { paymentRoundOffService } from './payment.roundoff.service';
import { orderRefundService } from './payment.orderRefund.service';
import type { PaymentShop } from './payment.source';
import { paymentUserSummaryService } from './payment.userSummary.service';
import { PAYMENT_WRITE_ROLES } from './payment.roles';
import { GATEWAY_REFUND_KINDS } from './payment.refundSections';
import { paymentRefundSections, refundViewerFor } from './payment.refundSections.service';
import { refundToSource, type RefundToSourceInput } from './payment.refundAction';
import { paymentLogsPdf } from './payment.logsPdf';
import { COIN_LOG_READ } from '../coin/coin.resolver';
import { assertCheckoutEligible } from './checkout-eligibility';
import { loadPodSummary } from '@modules/pods/pod/pod.loaders';import type { IdLike } from '@utils/request-cache';
import type { TableQueryInput } from '@utils/table-query';
import type { GraphQLContext } from '@context';
import { FINANCE_READER, hasRole, LOGS_READER, requireAuth, requireRole } from '@middleware/rbac';
import { validate } from '@utils/validate';
import { assertPodFinanceScope, podFinanceReadScope } from '../financeScope';
import { financeTargets } from '../financeScope.targets';
import { releasedPayoutsOut, reversalOut } from './payment.reversal';
import {
  dummyCheckoutSchema,
  dummyGiftCardCheckoutSchema,
  dummyProductCheckoutSchema,
  giftCardCheckoutSchema,
  productCheckoutGstSchema,
  productCheckoutSchema,
  productShippingQuoteSchema,
  razorpayOrderSchema,
  refundPaymentToSourceSchema,
  verifyRazorpaySchema,
} from './payment.validator';

const ADMIN_RW = PAYMENT_WRITE_ROLES;
// Read-only payment views. ZONAL_ADMIN opens the Admin pod-details page, whose
// Payments section lists a pod's transactions — same read scope it already has
// on podFinanceBreakdown and adminPodAttendees. Mutations stay on ADMIN_RW.
// The Finance analyst seat reads them too, and writes none.
const ADMIN_READ = [...ADMIN_RW, 'ZONAL_ADMIN', FINANCE_READER];
// Any payment's invoice — Finance reads them all; the buyer only their own.
const INVOICE_READ = [...ADMIN_RW, FINANCE_READER];
// Payment Logs, one payment's detail and User Refund Logs are also mounted in
// the Logs console. Refunds, retries and invoices stay with Finance.
const LOG_READ = [...ADMIN_READ, LOGS_READER];

/** The multi-ticket discount was removed; app versions already in the stores
 * still select these non-null fields, so they always answer 0. */
const retiredTicketDiscount = (): number => 0;

/** This checkout sells pod bookings, priced on the server. Without a pod the
 * only price would be the one the client typed, so there is nothing to sell. */
function assertPodCheckout(input: { pod_id?: string | null }): void {
  if (input.pod_id) return;
  throw new GraphQLError('Choose a pod to book', { extensions: { code: 'BAD_USER_INPUT' } });
}

export const paymentResolvers = {
  Payment: {
    pod: (parent: { pod_id?: IdLike }, _a: unknown, ctx: GraphQLContext) => loadPodSummary(ctx, parent.pod_id),
    ticket_discount_amount: retiredTicketDiscount,
    ticket_discount_pct: retiredTicketDiscount,
  },
  PaymentTotals: {
    ticket_discount_total: retiredTicketDiscount,
  },
  PaymentDetail: {
    // Lazy: the audit read does not pay for the Refund area unless the page selects it.
    refunds: (parent: { payment: { id: string } }, _a: unknown, ctx: GraphQLContext) =>
      paymentRefundSections(parent.payment.id, refundViewerFor(requireAuth(ctx))),
    released_payouts: (parent: { payment: { pod_id?: string | null } }) => releasedPayoutsOut(parent.payment.pod_id),
    reversal: (parent: { payment: { id: string } }) => reversalOut(parent.payment.id),
  },
  CheckoutQuote: {
    ticket_discount_amount: retiredTicketDiscount,
    ticket_discount_pct: retiredTicketDiscount,
  },
  Query: {
    // A city or zone admin reads the money of their own pods only, on every
    // list, total and single payment below.
    payments: async (_p: unknown, args: { filter?: any; limit?: number }, ctx: GraphQLContext) => {
      requireRole(ctx, ADMIN_READ);
      return paymentService.list(args.filter, args.limit ?? 200, await podFinanceReadScope(ctx, ADMIN_READ));
    },
    paymentTotals: async (_p: unknown, args: { filter?: any; shop?: PaymentShop | null }, ctx: GraphQLContext) => {
      requireRole(ctx, LOG_READ);
      return paymentService.totals(args.filter, args.shop, await podFinanceReadScope(ctx, LOG_READ));
    },
    // The three reads below are Payment Logs seen another way — one shop's
    // payments, the payments rounding added to, one shop's order refunds — so
    // they carry the same read roles and nothing wider.
    shopPaymentsTable: async (_p: unknown, args: { shop: PaymentShop; query?: TableQueryInput | null }, ctx: GraphQLContext) => {
      requireRole(ctx, LOG_READ);
      return paymentService.tableForShop(args.shop, args.query, await podFinanceReadScope(ctx, LOG_READ));
    },
    paymentRoundOffsTable: async (_p: unknown, args: { query?: TableQueryInput | null }, ctx: GraphQLContext) => {
      requireRole(ctx, LOG_READ);
      return paymentRoundOffService.table(args.query, await podFinanceReadScope(ctx, LOG_READ));
    },
    shopOrderRefundsTable: async (_p: unknown, args: { shop: PaymentShop; query?: TableQueryInput | null }, ctx: GraphQLContext) => {
      requireRole(ctx, LOG_READ);
      return orderRefundService.table(args.shop, args.query, await podFinanceReadScope(ctx, LOG_READ));
    },
    paymentsTable: async (_p: unknown, args: { query?: any }, ctx: GraphQLContext) => {
      requireRole(ctx, LOG_READ);
      return paymentService.table(args.query, await podFinanceReadScope(ctx, LOG_READ));
    },
    userRefundsTable: async (_p: unknown, args: { query?: any }, ctx: GraphQLContext) => {
      requireRole(ctx, LOG_READ);
      return paymentRefundService.table(args.query, await podFinanceReadScope(ctx, LOG_READ));
    },
    // Same read as the payment and refund logs; the coin half follows the
    // Duncit Coin ledger's own read, so a role without it gets coins: null.
    userFinanceSummary: async (_p: unknown, args: { user_id: string }, ctx: GraphQLContext) => {
      requireRole(ctx, LOG_READ);
      const scope = await podFinanceReadScope(ctx, LOG_READ);
      return paymentUserSummaryService.summary(args.user_id, !!ctx.user && hasRole(ctx.user, COIN_LOG_READ), scope);
    },
    payment: async (_p: unknown, args: { payment_doc_id: string }, ctx: GraphQLContext) => {
      requireRole(ctx, ADMIN_READ);
      await assertPodFinanceScope(ctx, ADMIN_READ, () => financeTargets.payment(args.payment_doc_id));
      return paymentService.getById(args.payment_doc_id);
    },
    paymentDetail: async (_p: unknown, args: { payment_doc_id: string }, ctx: GraphQLContext) => {
      requireRole(ctx, LOG_READ);
      await assertPodFinanceScope(ctx, LOG_READ, () => financeTargets.payment(args.payment_doc_id));
      const detail = await paymentDetailService.detail(args.payment_doc_id);
      if (!detail) {
        throw new GraphQLError('Payment not found', { extensions: { code: 'NOT_FOUND' } });
      }
      return detail;
    },
    myPayments: (_p: unknown, _a: unknown, ctx: GraphQLContext) => {
      const u = requireAuth(ctx);
      return paymentService.listForUser(u.id);
    },
    myPayment: (_p: unknown, args: { payment_doc_id: string }, ctx: GraphQLContext) => {
      // Scoped to the caller inside the query, so this needs no role — a buyer
      // can only ever read their own row.
      const u = requireAuth(ctx);
      return paymentService.getForUser(args.payment_doc_id, u.id);
    },
    checkoutQuote: async (
      _p: unknown,
      args: { input: { amount: number; pod_id?: string; seats?: number | null } },
      ctx: GraphQLContext
    ) => {
      const u = requireAuth(ctx);
      // The caller's own unlocked Smart Incentive is part of what they would pay.
      return paymentService.quoteCheckout(args.input, u.id);
    },
    recurringCheckoutQuote: (_p: unknown, _args: unknown, ctx: GraphQLContext) => {
      requireAuth(ctx);
      throw multiDateCheckoutRetired();
    },
    paymentLogsPdfBase64: async (_p: unknown, args: { query?: TableQueryInput | null; shop?: PaymentShop | null }, ctx: GraphQLContext) => {
      requireRole(ctx, LOG_READ);
      return paymentLogsPdf(args, await podFinanceReadScope(ctx, LOG_READ));
    },
    paymentInvoicePdfBase64: async (_p: unknown, args: { payment_doc_id: string }, ctx: GraphQLContext) => {
      // The buyer can download their own invoice; admins (support/finance) any,
      // a city admin those of their own city's pods.
      const u = requireAuth(ctx);
      const staff = hasRole(u, INVOICE_READ);
      if (staff && !(await paymentService.getForUser(args.payment_doc_id, u.id))) {
        await assertPodFinanceScope(ctx, INVOICE_READ, () => financeTargets.payment(args.payment_doc_id));
      }
      return paymentService.invoicePdfBase64(args.payment_doc_id, u.id, staff);
    },
    productShippingQuote: async (_p: unknown, args: { input: any }, ctx: GraphQLContext) => {
      requireAuth(ctx);
      const input = await validate(productShippingQuoteSchema, args.input);
      return paymentService.productShippingQuote(input);
    },
    productCheckoutGst: async (_p: unknown, args: { input: unknown }, ctx: GraphQLContext) => {
      const u = requireAuth(ctx);
      const input = await validate(productCheckoutGstSchema, args.input);
      return paymentService.productCheckoutGst(input, u.id);
    },
  },
  Mutation: {
    /*
      Every mutation below that STARTS a payment asserts the account is ready to
      pay first — a phone number to reach and a verified email for the receipt.
      Each input validator separately requires a billing address for its invoice.
      The account assertion is repeated per mutation rather than
      hidden in a wrapper so that adding a seventh way to pay without the gate
      is a visible omission in this file.

      verifyRazorpayPayment is deliberately NOT gated: by then the buyer's money
      has already moved, and refusing to record it would take the payment and
      lose the booking.
    */
    dummyCheckout: async (_p: unknown, args: { input: any }, ctx: GraphQLContext) => {
      const u = requireAuth(ctx);
      const input = await validate(dummyCheckoutSchema, args.input);
      await assertCheckoutEligible(u.id);
      assertNotMultiDateCheckout(input);
      assertPodCheckout(input);
      return paymentService.dummyCheckout(input, u.id);
    },
    createRazorpayOrder: async (_p: unknown, args: { input: any }, ctx: GraphQLContext) => {
      const u = requireAuth(ctx);
      const input = await validate(razorpayOrderSchema, args.input);
      await assertCheckoutEligible(u.id);
      assertNotMultiDateCheckout(input);
      assertPodCheckout(input);
      return paymentService.createRazorpayCheckout(input, u.id);
    },
    verifyRazorpayPayment: async (_p: unknown, args: { input: any }, ctx: GraphQLContext) => {
      const u = requireAuth(ctx);
      const input = await validate(verifyRazorpaySchema, args.input);
      return paymentService.verifyRazorpayCheckout(input, u.id);
    },
    refundPayment: async (_p: unknown, args: { payment_doc_id: string; reason?: string }, ctx: GraphQLContext) => {
      const admin = requireRole(ctx, ADMIN_RW);
      // A city admin refunds bookings of their own city's pods only.
      await assertPodFinanceScope(ctx, ADMIN_RW, () => financeTargets.payment(args.payment_doc_id));
      return paymentService.refund(args.payment_doc_id, args.reason, admin.id);
    },
    refundPaymentToSource: async (_p: unknown, args: { input: unknown }, ctx: GraphQLContext) => {
      const admin = requireRole(ctx, ADMIN_RW);
      const input: RefundToSourceInput = await validate(refundPaymentToSourceSchema, args.input);
      // The same city/zone limit as refundPayment, for the kinds that go back through the pod payment's own gateway.
      if (GATEWAY_REFUND_KINDS.has(input.kind)) {
        await assertPodFinanceScope(ctx, ADMIN_RW, () => financeTargets.payment(input.payment_doc_id));
      }
      await refundToSource(input, admin);
      const detail = await paymentDetailService.detail(input.payment_doc_id);
      if (!detail) {
        throw new GraphQLError('Payment not found', { extensions: { code: 'NOT_FOUND' } });
      }
      return detail;
    },
    retryPaymentSteps: async (
      _p: unknown,
      args: { payment_doc_id: string; step_keys?: string[] },
      ctx: GraphQLContext
    ) => {
      requireRole(ctx, ADMIN_RW);
      await assertPodFinanceScope(ctx, ADMIN_RW, () => financeTargets.payment(args.payment_doc_id));
      const { paymentFinalizer } = await import('./payment.finalize');
      // Awaited, unlike checkout's own fire-and-forget: whoever pressed Retry is
      // waiting to see whether it worked, and the answer is the fresh audit.
      await paymentFinalizer.retry(args.payment_doc_id, args.step_keys);
      const detail = await paymentDetailService.detail(args.payment_doc_id);
      if (!detail) {
        throw new GraphQLError('Payment not found', { extensions: { code: 'NOT_FOUND' } });
      }
      return detail;
    },
    dummyProductCheckout: async (_p: unknown, args: { input: any }, ctx: GraphQLContext) => {
      const u = requireAuth(ctx);
      const input = await validate(dummyProductCheckoutSchema, args.input);
      await assertCheckoutEligible(u.id);
      return paymentService.dummyProductCheckout(input, u.id);
    },
    createRazorpayProductOrder: async (_p: unknown, args: { input: any }, ctx: GraphQLContext) => {
      const u = requireAuth(ctx);
      const input = await validate(productCheckoutSchema, args.input);
      await assertCheckoutEligible(u.id);
      return paymentService.createRazorpayProductCheckout(input, u.id);
    },
    dummyGiftCardCheckout: async (_p: unknown, args: { input: any }, ctx: GraphQLContext) => {
      const u = requireAuth(ctx);
      const input = await validate(dummyGiftCardCheckoutSchema, args.input);
      await assertCheckoutEligible(u.id);
      return paymentService.dummyGiftCardCheckout(input, u.id);
    },
    createRazorpayGiftCardOrder: async (_p: unknown, args: { input: any }, ctx: GraphQLContext) => {
      const u = requireAuth(ctx);
      const input = await validate(giftCardCheckoutSchema, args.input);
      await assertCheckoutEligible(u.id);
      return paymentService.createRazorpayGiftCardCheckout(input, u.id);
    },
  },
};
