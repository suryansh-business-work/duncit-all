import { formatMoney } from './format-money';
import type { FulfilmentTone } from './product-orders';

/**
 * Product Returns and Deletion Refunds in the apps — what mWeb and the native
 * Studio both render: the Partner app's words and chip tones for a return, its
 * pickup and its refund (`partners.returns.*`), what each step on a return
 * says when it lands, and how a cancelled order's refund reads
 * (`partners.orders.refund*`, `partners.deletionRefunds.*`). Labels are literal
 * keys so the localization gate sees them.
 */

type Translate = (key: string, options?: { vars?: Record<string, string | number> }) => string;

/** A localization key and the chip tone it is shown with. */
export interface BrandToneLabel {
  key: string;
  tone: FulfilmentTone;
}

const DASH = '—';

// ── Product Returns ─────────────────────────────────────────────────────────

const RETURN_CANCELLED: BrandToneLabel = { key: 'partners.returns.status.cancelled', tone: 'neutral' };

const RETURN_STATUS: Readonly<Record<string, BrandToneLabel>> = {
  REQUESTED: { key: 'partners.returns.status.requested', tone: 'pending' },
  APPROVED: { key: 'partners.returns.status.approved', tone: 'moving' },
  PICKUP_SCHEDULED: { key: 'partners.returns.status.pickupScheduled', tone: 'moving' },
  RECEIVED: { key: 'partners.returns.status.received', tone: 'moving' },
  REFUNDED: { key: 'partners.returns.status.refunded', tone: 'done' },
  REJECTED: { key: 'partners.returns.status.rejected', tone: 'failed' },
  CANCELLED: RETURN_CANCELLED,
};

const PICKUP_STATE: Readonly<Record<string, string>> = {
  BOOKED: 'partners.returns.pickupState.booked',
  PICKUP_SCHEDULED: 'partners.returns.pickupState.scheduled',
  IN_TRANSIT: 'partners.returns.pickupState.inTransit',
  DELIVERED: 'partners.returns.pickupState.delivered',
  CANCELLED: 'partners.returns.pickupState.cancelled',
  FAILED: 'partners.returns.pickupState.failed',
};

const REFUND_STATE: Readonly<Record<string, string>> = {
  PENDING: 'partners.returns.refundState.pending',
  PROCESSED: 'partners.returns.refundState.processed',
  RECORDED: 'partners.returns.refundState.recorded',
  FAILED: 'partners.returns.refundState.failed',
};

/** A return's status chip. A status the apps do not know yet reads as the neutral "cancelled" words, never blank. */
export const brandReturnStatus = (status: string): BrandToneLabel => RETURN_STATUS[status] ?? RETURN_CANCELLED;

/** The return pickup's state; "none" for a state the apps do not know yet. */
export const brandReturnPickupStateKey = (state: string): string =>
  PICKUP_STATE[state] ?? 'partners.returns.pickupState.none';

/** The return refund's state; "none" for a state the apps do not know yet. */
export const brandReturnRefundStateKey = (status: string): string =>
  REFUND_STATE[status] ?? 'partners.returns.refundState.none';

/** The one-tap steps on an open return. */
export type BrandReturnStep = 'retryPickup' | 'received' | 'refund' | 'retryRefund';

/** What each step says when the server takes it. */
export const BRAND_RETURN_STEP_DONE: Readonly<Record<BrandReturnStep, string>> = {
  retryPickup: 'partners.returns.pickupRetried',
  received: 'partners.returns.markedReceived',
  refund: 'partners.returns.refundSent',
  retryRefund: 'partners.returns.refundSent',
};

/** What approving or rejecting a return says when the server takes it. */
export const BRAND_RETURN_DECISION_DONE: Readonly<Record<'approve' | 'reject', string>> = {
  approve: 'partners.returns.approved',
  reject: 'partners.returns.rejected',
};

/** The notice an action on a return leaves on the desk. */
export interface BrandReturnNotice {
  tone: 'success' | 'error';
  text: string;
}

/**
 * What an action the server took says. Razorpay can refuse a refund without
 * the mutation failing — the return then carries the error, and the notice
 * says it failed instead of `doneKey`.
 */
export function brandReturnNotice(
  t: Translate,
  action: string,
  next: Readonly<{ refund: { status: string; error?: string | null } }>,
  doneKey: string,
): BrandReturnNotice {
  const refused = (action === 'refund' || action === 'retryRefund') && next.refund.status === 'FAILED';
  return refused
    ? { tone: 'error', text: t('partners.returns.refundFailed', { vars: { error: next.refund.error ?? '' } }) }
    : { tone: 'success', text: t(doneKey) };
}

/** One line of a return or an order, as its items summary reads it. */
export interface BrandItemLine {
  name: string;
  qty: number;
}

function itemsSummary(
  items: readonly BrandItemLine[],
  line: (first: BrandItemLine) => string,
  more: (first: string, rest: number) => string,
): string {
  const [first] = items;
  if (!first) return DASH;
  const text = line(first);
  return items.length > 1 ? more(text, items.length - 1) : text;
}

/** A return's items: "Collar × 2", "Collar × 2 +1" when there are more, '—' for none. */
export const brandReturnItemsSummary = (t: Translate, items: readonly BrandItemLine[]): string =>
  itemsSummary(
    items,
    (first) => t('partners.returns.itemLine', { vars: { name: first.name, qty: first.qty } }),
    (first, more) => t('partners.returns.itemsMore', { vars: { first, more } }),
  );

/** An order's items, in the Partner app's order words — same shape as {@link brandReturnItemsSummary}. */
export const brandOrderItemsSummary = (t: Translate, items: readonly BrandItemLine[]): string =>
  itemsSummary(
    items,
    (first) => t('partners.orders.itemLine', { vars: { name: first.name, qty: first.qty } }),
    (first, more) => t('partners.orders.itemsMore', { vars: { first, more } }),
  );

// ── Deletion Refunds ────────────────────────────────────────────────────────

const NO_ORDER_REFUND: BrandToneLabel = { key: 'partners.orders.refundNone', tone: 'neutral' };

const ORDER_REFUND: Readonly<Record<string, BrandToneLabel>> = {
  PENDING: { key: 'partners.orders.refundPending', tone: 'pending' },
  PROCESSED: { key: 'partners.orders.refundProcessed', tone: 'done' },
  RECORDED: { key: 'partners.orders.refundRecorded', tone: 'moving' },
  FAILED: { key: 'partners.orders.refundFailed', tone: 'failed' },
};

/** A cancelled order's refund chip; "no refund" for a status the apps do not know yet. */
export const orderRefundStatus = (status: string): BrandToneLabel => ORDER_REFUND[status] ?? NO_ORDER_REFUND;

/** The cancelled order a deletion refund row shows. */
export interface DeletionRefundFactsSource {
  deletion_request_no?: string | null;
  brand_name?: string | null;
  total: number;
  currency_symbol?: string | null;
  cancelled_at?: string | null;
  refund: {
    amount: number;
    coins: number;
    refunded_at?: string | null;
    razorpay_refund_id?: string | null;
  };
}

/** The app's own date formats (admin-configured), so this module never picks one. */
export interface DeletionRefundFormats {
  formatDate: (iso: string) => string;
  formatDateTime: (iso: string) => string;
}

/** One `label: value` line of the row. */
export interface DeletionRefundFact {
  label: string;
  value: string | number;
}

/**
 * The Partner table's columns as the lines of one card: the request, the
 * brand, what the order cost and what goes back (money and coins), when it was
 * cancelled and refunded, and the Razorpay reference once there is one.
 */
export function deletionRefundFacts(
  t: Translate,
  row: Readonly<DeletionRefundFactsSource>,
  { formatDate, formatDateTime }: DeletionRefundFormats,
): DeletionRefundFact[] {
  const money = (amount: number) => formatMoney(amount, { decimals: 2, symbol: row.currency_symbol || undefined });
  const facts: DeletionRefundFact[] = [
    { label: t('partners.deletionRefunds.colRequest'), value: row.deletion_request_no || DASH },
    { label: t('partners.deletionRefunds.colBrand'), value: row.brand_name || DASH },
    { label: t('partners.deletionRefunds.colOrderTotal'), value: money(row.total) },
    { label: t('partners.deletionRefunds.colRefundAmount'), value: money(row.refund.amount) },
    { label: t('partners.deletionRefunds.colRefundCoins'), value: row.refund.coins },
    { label: t('partners.deletionRefunds.colCancelledOn'), value: row.cancelled_at ? formatDate(row.cancelled_at) : DASH },
    {
      label: t('partners.deletionRefunds.colRefundedOn'),
      value: row.refund.refunded_at ? formatDateTime(row.refund.refunded_at) : DASH,
    },
  ];
  if (row.refund.razorpay_refund_id) {
    facts.push({ label: t('partners.deletionRefunds.colRefundRef'), value: row.refund.razorpay_refund_id });
  }
  return facts;
}
