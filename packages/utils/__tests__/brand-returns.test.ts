import { describe, expect, it } from 'vitest';

import {
  BRAND_RETURN_DECISION_DONE,
  BRAND_RETURN_STEP_DONE,
  brandOrderItemsSummary,
  brandReturnItemsSummary,
  brandReturnNotice,
  brandReturnPickupStateKey,
  brandReturnRefundStateKey,
  brandReturnStatus,
  deletionRefundFacts,
  orderRefundStatus,
  type DeletionRefundFactsSource,
} from '../src/brand-returns';

/** Echoes the key and its vars, so a test can see exactly what was asked for. */
const t = (key: string, options?: { vars?: Record<string, string | number> }) =>
  options?.vars ? `${key} ${JSON.stringify(options.vars)}` : key;

describe('brandReturnStatus', () => {
  it('names each known status with its chip tone', () => {
    expect(brandReturnStatus('REQUESTED')).toEqual({ key: 'partners.returns.status.requested', tone: 'pending' });
    expect(brandReturnStatus('APPROVED')).toEqual({ key: 'partners.returns.status.approved', tone: 'moving' });
    expect(brandReturnStatus('PICKUP_SCHEDULED')).toEqual({ key: 'partners.returns.status.pickupScheduled', tone: 'moving' });
    expect(brandReturnStatus('RECEIVED')).toEqual({ key: 'partners.returns.status.received', tone: 'moving' });
    expect(brandReturnStatus('REFUNDED')).toEqual({ key: 'partners.returns.status.refunded', tone: 'done' });
    expect(brandReturnStatus('REJECTED')).toEqual({ key: 'partners.returns.status.rejected', tone: 'failed' });
    expect(brandReturnStatus('CANCELLED')).toEqual({ key: 'partners.returns.status.cancelled', tone: 'neutral' });
  });

  it('reads a status the apps do not know yet as the neutral cancelled words, never blank', () => {
    expect(brandReturnStatus('ESCALATED')).toEqual({ key: 'partners.returns.status.cancelled', tone: 'neutral' });
  });
});

describe('brandReturnPickupStateKey', () => {
  it('names each pickup state', () => {
    expect(brandReturnPickupStateKey('BOOKED')).toBe('partners.returns.pickupState.booked');
    expect(brandReturnPickupStateKey('PICKUP_SCHEDULED')).toBe('partners.returns.pickupState.scheduled');
    expect(brandReturnPickupStateKey('IN_TRANSIT')).toBe('partners.returns.pickupState.inTransit');
    expect(brandReturnPickupStateKey('DELIVERED')).toBe('partners.returns.pickupState.delivered');
    expect(brandReturnPickupStateKey('CANCELLED')).toBe('partners.returns.pickupState.cancelled');
    expect(brandReturnPickupStateKey('FAILED')).toBe('partners.returns.pickupState.failed');
  });

  it('reads no pickup, or an unknown state, as none', () => {
    expect(brandReturnPickupStateKey('')).toBe('partners.returns.pickupState.none');
    expect(brandReturnPickupStateKey('LOST')).toBe('partners.returns.pickupState.none');
  });
});

describe('brandReturnRefundStateKey', () => {
  it('names each refund state', () => {
    expect(brandReturnRefundStateKey('PENDING')).toBe('partners.returns.refundState.pending');
    expect(brandReturnRefundStateKey('PROCESSED')).toBe('partners.returns.refundState.processed');
    expect(brandReturnRefundStateKey('RECORDED')).toBe('partners.returns.refundState.recorded');
    expect(brandReturnRefundStateKey('FAILED')).toBe('partners.returns.refundState.failed');
  });

  it('reads no refund, or an unknown state, as none', () => {
    expect(brandReturnRefundStateKey('NONE')).toBe('partners.returns.refundState.none');
  });
});

describe('BRAND_RETURN_STEP_DONE', () => {
  it('says what each step did; both refund steps say the refund was sent', () => {
    expect(BRAND_RETURN_STEP_DONE).toEqual({
      retryPickup: 'partners.returns.pickupRetried',
      received: 'partners.returns.markedReceived',
      refund: 'partners.returns.refundSent',
      retryRefund: 'partners.returns.refundSent',
    });
  });
});

describe('BRAND_RETURN_DECISION_DONE', () => {
  it('says the return was approved or rejected', () => {
    expect(BRAND_RETURN_DECISION_DONE).toEqual({
      approve: 'partners.returns.approved',
      reject: 'partners.returns.rejected',
    });
  });
});

describe('brandReturnNotice', () => {
  const processed = { refund: { status: 'PROCESSED', error: null } };
  const failed = { refund: { status: 'FAILED', error: 'Insufficient balance' } };

  it('says the step landed when the server took it', () => {
    expect(brandReturnNotice(t, 'received', processed, 'partners.returns.markedReceived')).toEqual({
      tone: 'success',
      text: 'partners.returns.markedReceived',
    });
  });

  it('says a refund Razorpay refused failed, with its reason, on both refund steps', () => {
    const refusal = { tone: 'error', text: 'partners.returns.refundFailed {"error":"Insufficient balance"}' };
    expect(brandReturnNotice(t, 'refund', failed, 'partners.returns.refundSent')).toEqual(refusal);
    expect(brandReturnNotice(t, 'retryRefund', failed, 'partners.returns.refundSent')).toEqual(refusal);
  });

  it('reads a refusal without a reason as an empty reason, never "null"', () => {
    expect(brandReturnNotice(t, 'refund', { refund: { status: 'FAILED' } }, 'partners.returns.refundSent').text).toBe(
      'partners.returns.refundFailed {"error":""}',
    );
  });

  it('does not read a failed refund into a step that is not a refund', () => {
    expect(brandReturnNotice(t, 'approve', failed, 'partners.returns.approved')).toEqual({
      tone: 'success',
      text: 'partners.returns.approved',
    });
  });
});

describe('items summaries', () => {
  const one = [{ name: 'Collar', qty: 2 }];
  const three = [...one, { name: 'Leash', qty: 1 }, { name: 'Bowl', qty: 4 }];

  it('reads one return line as the line alone', () => {
    expect(brandReturnItemsSummary(t, one)).toBe('partners.returns.itemLine {"name":"Collar","qty":2}');
  });

  it('reads several return lines as the first plus how many more', () => {
    expect(brandReturnItemsSummary(t, three)).toBe(
      'partners.returns.itemsMore {"first":"partners.returns.itemLine {\\"name\\":\\"Collar\\",\\"qty\\":2}","more":2}',
    );
  });

  it('uses the order words for an order', () => {
    expect(brandOrderItemsSummary(t, one)).toBe('partners.orders.itemLine {"name":"Collar","qty":2}');
    expect(brandOrderItemsSummary(t, three)).toBe(
      'partners.orders.itemsMore {"first":"partners.orders.itemLine {\\"name\\":\\"Collar\\",\\"qty\\":2}","more":2}',
    );
  });

  it('reads no lines as a dash', () => {
    expect(brandReturnItemsSummary(t, [])).toBe('—');
    expect(brandOrderItemsSummary(t, [])).toBe('—');
  });
});

describe('orderRefundStatus', () => {
  it('names each refund status with its chip tone', () => {
    expect(orderRefundStatus('PENDING')).toEqual({ key: 'partners.orders.refundPending', tone: 'pending' });
    expect(orderRefundStatus('PROCESSED')).toEqual({ key: 'partners.orders.refundProcessed', tone: 'done' });
    expect(orderRefundStatus('RECORDED')).toEqual({ key: 'partners.orders.refundRecorded', tone: 'moving' });
    expect(orderRefundStatus('FAILED')).toEqual({ key: 'partners.orders.refundFailed', tone: 'failed' });
  });

  it('reads no refund, or an unknown status, as no refund', () => {
    expect(orderRefundStatus('NONE')).toEqual({ key: 'partners.orders.refundNone', tone: 'neutral' });
  });
});

describe('deletionRefundFacts', () => {
  const formats = {
    formatDate: (iso: string) => `date(${iso})`,
    formatDateTime: (iso: string) => `datetime(${iso})`,
  };
  const refunded: DeletionRefundFactsSource = {
    deletion_request_no: 'DEL-7',
    brand_name: 'Pawsome',
    total: 1234.5,
    currency_symbol: '$',
    cancelled_at: '2026-12-01',
    refund: { amount: 1000, coins: 30, refunded_at: '2026-12-02T10:00:00Z', razorpay_refund_id: 'rfnd_1' },
  };

  it('lists every column of a refunded order, money to two decimals in its own currency, the Razorpay reference last', () => {
    expect(deletionRefundFacts(t, refunded, formats)).toEqual([
      { label: 'partners.deletionRefunds.colRequest', value: 'DEL-7' },
      { label: 'partners.deletionRefunds.colBrand', value: 'Pawsome' },
      { label: 'partners.deletionRefunds.colOrderTotal', value: '$1,234.50' },
      { label: 'partners.deletionRefunds.colRefundAmount', value: '$1,000.00' },
      { label: 'partners.deletionRefunds.colRefundCoins', value: 30 },
      { label: 'partners.deletionRefunds.colCancelledOn', value: 'date(2026-12-01)' },
      { label: 'partners.deletionRefunds.colRefundedOn', value: 'datetime(2026-12-02T10:00:00Z)' },
      { label: 'partners.deletionRefunds.colRefundRef', value: 'rfnd_1' },
    ]);
  });

  it('dashes what is not known yet, falls back to rupees, and leaves the reference out until there is one', () => {
    const pending: DeletionRefundFactsSource = {
      deletion_request_no: '',
      brand_name: null,
      total: 500,
      currency_symbol: '',
      cancelled_at: null,
      refund: { amount: 500, coins: 0, refunded_at: null, razorpay_refund_id: '' },
    };
    expect(deletionRefundFacts(t, pending, formats)).toEqual([
      { label: 'partners.deletionRefunds.colRequest', value: '—' },
      { label: 'partners.deletionRefunds.colBrand', value: '—' },
      { label: 'partners.deletionRefunds.colOrderTotal', value: '₹500.00' },
      { label: 'partners.deletionRefunds.colRefundAmount', value: '₹500.00' },
      { label: 'partners.deletionRefunds.colRefundCoins', value: 0 },
      { label: 'partners.deletionRefunds.colCancelledOn', value: '—' },
      { label: 'partners.deletionRefunds.colRefundedOn', value: '—' },
    ]);
  });
});
