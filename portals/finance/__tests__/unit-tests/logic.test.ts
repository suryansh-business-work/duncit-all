import { describe, expect, it } from 'vitest';
import { fmt, paymentTableFilter, STATUS_COLORS } from '../../src/pages/finance/payment-logs-page/helpers';
import {
  BACKOUT_STATUS_COLORS,
  BACKOUT_STATUS_LABELS,
  canProcessRefund,
  fmtDate,
  money as backoutMoney,
  REFUND_STATUS_COLORS,
  type BackoutRefundRequest,
} from '../../src/pages/finance/backout-refund-page/queries';
import {
  buildRefundSections,
  gatewayLabel,
  paidVia,
  processedLabel,
  refundDeductionPct,
} from '../../src/pages/finance/backout-refund-page/refundParts';
import {
  labelize,
  tableStateToExpenseFilter,
} from '../../src/pages/finance/expense-management-page/queries';
import {
  groupReleasesByPod,
  money as podMoney,
  type PodReleaseRow,
} from '../../src/pages/finance/pod-finance-page/queries';
import { toReviewInput } from '../../src/pages/finance/payment-release-page/payment-release-review/payment-release-review.form';
import { releasePath } from '../../src/pages/finance/payment-release-page/PaymentReleaseTable';
import { buildReleaseRequestView } from '../../src/pages/finance/payment-release-page/detail/release-terms';
import {
  makeClubAdminDetailRelease,
  makeDetailBreakdown,
  makeDetailRelease,
  makeHostDetailRelease,
} from '../mocks/payment-release.mock';

describe('payment-logs helpers', () => {
  it('formats money with default and custom symbol', () => {
    expect(fmt(1000)).toBe('₹1000.00');
    expect(fmt(1000, '$')).toBe('$1000.00');
  });

  it('exposes a status color map', () => {
    expect(STATUS_COLORS.SUCCESS).toBe('success');
    expect(STATUS_COLORS.FAILED).toBe('error');
  });

  it('builds a payment filter from search + status', () => {
    expect(paymentTableFilter({ search: '  ', filters: [] })).toBeUndefined();
    expect(paymentTableFilter({ search: 'abc', filters: [] })).toEqual({ search: 'abc' });
    expect(
      paymentTableFilter({ search: '', filters: [{ field: 'status', op: 'eq', value: 'SUCCESS' }] }),
    ).toEqual({ status: 'SUCCESS' });
    // filter present but not eq → ignored
    expect(
      paymentTableFilter({ search: '', filters: [{ field: 'status', op: 'ne', value: 'X' }] }),
    ).toBeUndefined();
    expect(
      paymentTableFilter({
        search: 'q',
        filters: [{ field: 'status', op: 'eq', value: 'FAILED' }],
      }),
    ).toEqual({ search: 'q', status: 'FAILED' });
  });
});

describe('backout-refund queries logic', () => {
  it('formats money and dates', () => {
    expect(backoutMoney('₹', 250)).toBe('₹250.00');
    expect(fmtDate(null)).toBe('—');
    expect(fmtDate('not-a-date')).toBe('—');
    expect(fmtDate('2024-01-02T03:04:05.000Z')).not.toBe('—');
  });

  it('exposes the refund status color map', () => {
    expect(REFUND_STATUS_COLORS.PROCESSED).toBe('success');
    expect(REFUND_STATUS_COLORS.NOT_ELIGIBLE).toBe('error');
  });

  it('exposes the backout status labels + colors', () => {
    expect(BACKOUT_STATUS_LABELS.IN_PROCESS).toBe('Backout In Process');
    expect(BACKOUT_STATUS_LABELS.CANCELLED).toBe('Backout Cancelled');
    expect(BACKOUT_STATUS_LABELS.SPOT_FILLED).toBe('Spot Filled');
    expect(BACKOUT_STATUS_COLORS.SPOT_FILLED).toBe('success');
    expect(BACKOUT_STATUS_COLORS.IN_PROCESS).toBe('warning');
  });

  it('derives refund eligibility from the latest backout status', () => {
    const base = {
      backout_status: 'SPOT_FILLED',
      payment_id: 'pay_1',
      refund_processed_at: null,
    } as BackoutRefundRequest;
    expect(canProcessRefund(base)).toBe(true);
    expect(canProcessRefund({ ...base, backout_status: 'IN_PROCESS' } as BackoutRefundRequest)).toBe(false);
    expect(canProcessRefund({ ...base, backout_status: 'CANCELLED' } as BackoutRefundRequest)).toBe(false);
    expect(canProcessRefund({ ...base, payment_id: null } as BackoutRefundRequest)).toBe(false);
    expect(
      canProcessRefund({ ...base, refund_processed_at: '2024-01-04T10:00:00Z' } as BackoutRefundRequest),
    ).toBe(false);
  });

  // Echoes the key with its vars, so a label names the copy it renders.
  const t = ((key: string, opts?: { vars?: Record<string, unknown> }) =>
    opts?.vars ? `${key}${JSON.stringify(opts.vars)}` : key) as Parameters<typeof buildRefundSections>[3];
  const refundRow = (over: Partial<BackoutRefundRequest> = {}) =>
    ({
      payment_amount: 1000,
      backout_status: 'SPOT_FILLED',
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
      ...over,
    }) as BackoutRefundRequest;
  const line = (section: { lines: { key: string; value: string; label: string }[] } | undefined, key: string) =>
    section?.lines.find((l) => l.key === key);

  it('builds the gateway box from the request snapshot', () => {
    const [cash] = buildRefundSections(refundRow(), '₹', 25, t); // snapshot 10% wins over 25%
    expect(cash.part).toBe('CASH');
    expect(cash.title).toBe('finance.backoutRefund.methodRazorpay');
    expect(line(cash, 'deduction')).toMatchObject({
      label: 'finance.backoutRefund.backoutDeduction{"pct":10}',
      value: '- ₹100.00',
    });
    expect(line(cash, 'refund')?.value).toBe('₹900.00');
    expect(cash.summary).toBe('₹900.00');
    expect(cash.processedAt).toBeNull();
  });

  it('splits a part-coin booking into a gateway box and a coin box, each with the deduction', () => {
    const sections = buildRefundSections(
      refundRow({ coins_paid: 50, coins_refunded: 45, refund_parts: ['CASH', 'COINS'] }),
      '₹',
      25,
      t,
    );
    expect(sections.map((s) => s.part)).toEqual(['CASH', 'COINS']);
    expect(paidVia(sections)).toEqual(['finance.backoutRefund.methodRazorpay', 'finance.backoutRefund.methodCoins']);
    const coins = sections[1];
    expect(line(coins, 'coins-paid')?.value).toBe('50');
    expect(line(coins, 'coins-deduction')).toMatchObject({
      label: 'finance.backoutRefund.coinDeduction{"pct":10}',
      value: '- 5',
    });
    expect(line(coins, 'coins-refund')?.value).toBe('45');

    // A coin-only booking has no gateway box at all.
    const coinOnly = buildRefundSections(
      refundRow({ payment_amount: 0, payment_gateway: 'COINS', coins_paid: 50, refund_parts: ['COINS'] }),
      '₹',
      25,
      t,
    );
    expect(paidVia(coinOnly)).toEqual(['finance.backoutRefund.methodCoins']);
  });

  it('revokes only the refunded share of earned coins, after the coins are back', () => {
    const row = refundRow({
      coins_paid: 50,
      coins_refunded: 45,
      coins_earned_share: 20,
      coins_to_revoke: 18,
      refund_parts: ['CASH', 'COINS', 'EARN_REVOKE'],
      pending_refund_parts: ['COINS', 'EARN_REVOKE'],
    });
    const earn = buildRefundSections(row, '₹', 25, t)[2];
    expect(line(earn, 'earn-share')?.value).toBe('20');
    expect(line(earn, 'earn-kept')?.value).toBe('- 2');
    expect(line(earn, 'earn-revoke')?.value).toBe('18');
    expect(earn.summary).toBe('- 18');
    // Blocked until the coin refund lands — the revocation is taken from it.
    expect(earn.blockedReason).toBe('finance.backoutRefund.coinsFirst');
    expect(buildRefundSections({ ...row, pending_refund_parts: ['EARN_REVOKE'] }, '₹', 25, t)[2].blockedReason).toBeNull();

    // Processed with a short balance: the shortfall is shown, not hidden.
    const short = buildRefundSections(
      { ...row, pending_refund_parts: [], earn_revoke_processed_at: '2024-01-04T10:00:00Z', coins_revoked: 11 },
      '₹',
      25,
      t,
    )[2];
    expect(line(short, 'earn-revoked')?.value).toBe('11');
    expect(line(short, 'earn-shortfall')?.value).toBe('7');
    // Fully revoked: no shortfall line.
    const full = buildRefundSections(
      { ...row, pending_refund_parts: [], earn_revoke_processed_at: '2024-01-04T10:00:00Z', coins_revoked: 18 },
      '₹',
      25,
      t,
    )[2];
    expect(line(full, 'earn-shortfall')).toBeUndefined();
  });

  it('labels each gateway and clamps the deduction pct', () => {
    expect(gatewayLabel('DUMMY', t)).toBe('finance.backoutRefund.methodTestGateway');
    expect(gatewayLabel('COUPON', t)).toBe('finance.backoutRefund.methodCoupon');
    expect(gatewayLabel('COINS', t)).toBe('finance.backoutRefund.methodCoins');
    expect(gatewayLabel(null, t)).toBe('finance.backoutRefund.methodGateway');
    expect(refundDeductionPct(refundRow({ deduction_pct: 200 }), 0)).toBe(100);
    expect(refundDeductionPct(refundRow({ deduction_pct: -5 }), 0)).toBe(0);
    // no snapshot pct → the global setting; NaN → 0
    const noPct = { deduction_pct: null } as unknown as Partial<BackoutRefundRequest>;
    expect(refundDeductionPct(refundRow(noPct), 20)).toBe(20);
    expect(refundDeductionPct(refundRow(noPct), Number.NaN)).toBe(0);
    // No snapshot amount and no refund figure → ₹0, refund falls back to amount − deduction.
    const [legacy] = buildRefundSections(
      refundRow({ payment_amount: null, refund_amount: null, refund_parts: [] }),
      '₹',
      0,
      t,
    );
    expect(line(legacy, 'paid')?.value).toBe('₹0.00');
    expect(line(legacy, 'refund')?.value).toBe('₹0.00');
  });

  it('labels a part pending until it has a processed stamp', () => {
    expect(processedLabel(null, t)).toBe('finance.backoutRefund.partPending');
    expect(processedLabel('2024-01-04T10:00:00Z', t)).toContain('finance.backoutRefund.partProcessed');
  });
});

describe('expense queries logic', () => {
  it('labelizes snake case including empty segments', () => {
    expect(labelize('BANK_TRANSFER')).toBe('Bank Transfer');
    expect(labelize('a__b')).toBe('A  B');
  });

  it('maps table state to an expense filter across every field/op', () => {
    expect(tableStateToExpenseFilter({ search: '', filters: [] } as any)).toBeUndefined();
    const filter = tableStateToExpenseFilter({
      search: '  coffee  ',
      filters: [
        { field: 'category', op: 'eq', value: 'RENT' },
        { field: 'payment_method', op: 'eq', value: 'UPI' },
        { field: 'date', op: 'between', values: ['2020-01-01', '2020-12-31'] },
        { field: 'amount', op: 'gte', value: '100' },
      ],
    } as any);
    expect(filter).toEqual({
      search: 'coffee',
      category: 'RENT',
      payment_method: 'UPI',
      from: '2020-01-01',
      to: '2020-12-31',
      min_amount: 100,
    });
  });

  it('handles lte and single-sided amount/date bounds', () => {
    const filter = tableStateToExpenseFilter({
      search: '',
      filters: [
        { field: 'date', op: 'lte', value: '2021-06-01' },
        { field: 'amount', op: 'lte', value: '900' },
      ],
    } as any);
    expect(filter).toEqual({ to: '2021-06-01', max_amount: 900 });
  });

  it('ignores an unhandled op (default range bounds)', () => {
    const filter = tableStateToExpenseFilter({
      search: '',
      filters: [{ field: 'amount', op: 'eq', value: '5' }],
    } as any);
    expect(filter).toBeUndefined();
  });

  it('handles date gte (open-ended to) and an empty category value', () => {
    const filter = tableStateToExpenseFilter({
      search: '',
      filters: [
        { field: 'date', op: 'gte', value: '2020-01-01' },
        { field: 'category', op: 'eq', value: '' },
        { field: 'amount', op: 'gte', value: '' },
      ],
    } as any);
    expect(filter).toEqual({ from: '2020-01-01' });
  });
});

describe('pod-finance queries logic', () => {
  const rows: PodReleaseRow[] = [
    { id: '1', pod_id: 'p1', pod_title: 'Alpha', kind: 'HOST_PAYMENT', status: 'PENDING', amount_requested: 100, requested_at: '2024-01-01' },
    { id: '2', pod_id: 'p1', pod_title: 'Alpha', kind: 'VENUE_BILLING', status: 'APPROVED', amount_requested: 50, requested_at: '2024-02-01' },
    { id: '3', pod_id: 'p2', pod_title: 'Beta', kind: 'HOST_PAYMENT', status: 'PENDING', amount_requested: 0, requested_at: '2024-01-15' },
  ];

  it('formats money', () => {
    expect(podMoney('₹', 12)).toBe('₹12.00');
  });

  it('groups releases by pod and tracks latest activity', () => {
    const groups = groupReleasesByPod(rows);
    expect(groups).toHaveLength(2);
    const alpha = groups.find((g) => g.pod_id === 'p1')!;
    expect(alpha.releases_count).toBe(2);
    expect(alpha.requested_total).toBe(150);
    expect(alpha.last_requested_at).toBe('2024-02-01');
    expect(alpha.status_counts).toEqual({ PENDING: 1, APPROVED: 1 });
  });

  it('orders the grouped pods newest activity first', () => {
    // The in-memory search/sort/paging the old applyPodFinanceQuery did is now
    // the shared clientTableFetch, driven through PodFinancePage in
    // pod-finance.test.tsx; what stays here is the grouping's own order.
    expect(groupReleasesByPod(rows).map((g) => g.pod_title)).toEqual(['Alpha', 'Beta']);
    expect(groupReleasesByPod([...rows].reverse()).map((g) => g.pod_id)).toEqual(['p1', 'p2']);
  });
});

describe('payment-release toReviewInput', () => {
  it('maps a full approval to the requested amount', () => {
    expect(toReviewInput({ status: 'APPROVED', approval_type: 'FULL', approved_amount: 1, approval_reason: '' }, 900)).toEqual({
      status: 'APPROVED',
      approval_type: 'FULL',
      approved_amount: 900,
      approval_reason: undefined,
    });
  });

  it('maps a partial approval to the entered amount and keeps the reason', () => {
    expect(toReviewInput({ status: 'APPROVED', approval_type: 'PARTIAL', approved_amount: 250, approval_reason: 'partial' }, 900)).toEqual({
      status: 'APPROVED',
      approval_type: 'PARTIAL',
      approved_amount: 250,
      approval_reason: 'partial',
    });
  });

  it('drops the approval_type on rejection', () => {
    expect(toReviewInput({ status: 'REJECTED', approval_type: 'FULL', approved_amount: 5, approval_reason: 'no' }, 900)).toEqual({
      status: 'REJECTED',
      approval_type: undefined,
      approved_amount: 5,
      approval_reason: 'no',
    });
  });
});

describe('payment-release releasePath', () => {
  it('opens a request on its own page', () => {
    expect(releasePath({ id: 'batch-1' })).toBe('/payment-release/batch-1');
  });

  it('keeps an id that is not URL-safe in one path segment', () => {
    expect(releasePath({ id: 'pod 1/legacy' })).toBe('/payment-release/pod%201%2Flegacy');
  });
});

describe('payment-release buildReleaseRequestView', () => {
  // One completion: the venue's ₹750 side (₹300 slot + ₹450 bill), the host's
  // payout and a club-admin cut that is already approved.
  const venue = makeDetailRelease();
  const host = makeHostDetailRelease();
  const club = makeClubAdminDetailRelease();

  it('reads the venue terms off the venue’s own release, wherever it sits in the list', () => {
    const view = buildReleaseRequestView([host, club, venue]);
    expect(view.terms).toEqual({
      slot_price: 300,
      bill: 450,
      slot_included: true,
      // The venue release's share, not the host's ₹361.67 that came first.
      venue_amount: 750,
      attended_seats: 8,
      booked_seats: 10,
      // A booking from before offers: nothing on top, no minimum.
      extra: 0,
      min_guests: 0,
      people_counted: 0,
    });
    expect(view.agreed).toBeNull();
    expect(view.hasVenue).toBe(true);
    expect(view.billUrl).toBe('https://cdn.test/bill.pdf');
  });

  it('falls back to any payout’s snapshot on a pod with no venue payout, with no venue amount', () => {
    const view = buildReleaseRequestView([
      makeHostDetailRelease({ breakdown: makeDetailBreakdown({ venue_bill: 0, venue_slot_price: 0, include_slot_price: false }) }),
    ]);
    expect(view.terms).toEqual({
      slot_price: 0,
      bill: 0,
      slot_included: false,
      venue_amount: 0,
      attended_seats: 8,
      booked_seats: 10,
      extra: 0,
      min_guests: 0,
      people_counted: 0,
    });
    expect(view.hasVenue).toBe(false);
    expect(view.billUrl).toBe('');
  });

  it('skips a venue release that carries no snapshot', () => {
    const view = buildReleaseRequestView([makeDetailRelease({ breakdown: null }), host]);
    expect(view.hasVenue).toBe(false);
    expect(view.terms?.venue_amount).toBe(0);
    expect(view.terms?.bill).toBe(450);
  });

  // Frozen at completion: what the venue charged beyond the agreed amount, and
  // for a per-guest booking its minimum and the guests it was paid for.
  it('carries the extra charges, the minimum guests and the guests paid for', () => {
    const breakdown = makeDetailBreakdown({ venue_extra_amount: 250, venue_min_guests: 8, venue_pax: 9 });
    const view = buildReleaseRequestView([makeDetailRelease({ breakdown })]);
    expect(view.terms).toMatchObject({ extra: 250, min_guests: 8, people_counted: 9 });
  });

  it('states the agreed offer only when both its model and its rate were frozen', () => {
    const agreed = (venue_agreed_model: string | null, venue_agreed_rate: number | null) =>
      buildReleaseRequestView([
        makeDetailRelease({ breakdown: makeDetailBreakdown({ venue_agreed_model, venue_agreed_rate }) }),
      ]).agreed;
    // Frozen before the venue-offer pricing switches: GST and commission on top.
    const onTop = { gstInclusive: false, commissionInclusive: false };
    expect(agreed('PER_GUEST', 300)).toEqual({ model: 'PER_GUEST', rate: 300, ...onTop });
    // A rate of 0 is still an agreed rate.
    expect(agreed('FLAT', 0)).toEqual({ model: 'FLAT', rate: 0, ...onTop });
    expect(agreed('PER_HOUR', null)).toBeNull();
    expect(agreed(null, 300)).toBeNull();
  });

  it("says whether the agreed price held the venue's GST and Duncit's commission, as frozen at completion", () => {
    const frozen = (venue_gst_inclusive: boolean, venue_commission_inclusive: boolean) =>
      buildReleaseRequestView([
        makeDetailRelease({
          breakdown: makeDetailBreakdown({ venue_agreed_model: 'FLAT', venue_agreed_rate: 1000, venue_gst_inclusive, venue_commission_inclusive }),
        }),
      ]).agreed;
    expect(frozen(true, true)).toEqual({ model: 'FLAT', rate: 1000, gstInclusive: true, commissionInclusive: true });
    expect(frozen(false, true)).toEqual({ model: 'FLAT', rate: 1000, gstInclusive: false, commissionInclusive: true });
    expect(frozen(true, false)).toEqual({ model: 'FLAT', rate: 1000, gstInclusive: true, commissionInclusive: false });
  });

  it('has no agreed offer without a current snapshot to read it from', () => {
    const legacy = makeDetailBreakdown({ version: 1, venue_agreed_model: 'FLAT', venue_agreed_rate: 500 });
    expect(buildReleaseRequestView([makeDetailRelease({ breakdown: legacy })]).agreed).toBeNull();
    expect(buildReleaseRequestView([]).agreed).toBeNull();
  });

  it('has no terms for a legacy v1 snapshot, or for a request with no breakdown at all', () => {
    expect(buildReleaseRequestView([makeDetailRelease({ breakdown: makeDetailBreakdown({ version: 1 }) })]).terms).toBeNull();
    expect(buildReleaseRequestView([makeDetailRelease({ breakdown: null })]).terms).toBeNull();
    expect(buildReleaseRequestView([]).terms).toBeNull();
  });

  it('lists each media file once, in the order first seen', () => {
    const clip = { url: 'https://cdn.test/clip.mp4', type: 'VIDEO' };
    const photo = { url: 'https://cdn.test/a.jpg', type: 'IMAGE' };
    const extra = { url: 'https://cdn.test/b.jpg', type: 'IMAGE' };
    const view = buildReleaseRequestView([
      makeDetailRelease({ evidence_media: [photo, clip] }),
      makeHostDetailRelease({ evidence_media: [clip, extra, photo] }),
      makeClubAdminDetailRelease({ evidence_media: null }),
    ]);
    expect(view.media).toEqual([photo, clip, extra]);
  });

  it('lists each distinct note once, trimmed, and skips the empty ones', () => {
    const view = buildReleaseRequestView([
      makeDetailRelease({ notes: ' Paid in cash ' }),
      makeHostDetailRelease({ notes: 'Paid in cash' }),
      makeClubAdminDetailRelease({ notes: null }),
      makeDetailRelease({ id: 'rel-4', notes: '   ' }),
      makeDetailRelease({ id: 'rel-5', notes: 'Bill covers extras only' }),
    ]);
    expect(view.notes).toEqual(['Paid in cash', 'Bill covers extras only']);
  });

  it('takes the first bill that was uploaded', () => {
    const view = buildReleaseRequestView([
      makeHostDetailRelease(),
      makeDetailRelease({ bill_url: 'https://cdn.test/first.pdf' }),
      makeDetailRelease({ id: 'rel-4', bill_url: 'https://cdn.test/second.pdf' }),
    ]);
    expect(view.billUrl).toBe('https://cdn.test/first.pdf');
  });

  it('totals only what is still pending', () => {
    const view = buildReleaseRequestView([venue, host, club]);
    expect(view.pending.map((r) => r.id)).toEqual(['rel-venue', 'rel-host']);
    // 675 + 325.50 — the approved ₹40 is not asked for again.
    expect(view.pendingTotal).toBe(1000.5);
  });

  it('totals zero when nothing is pending, and counts a zero-amount payout as pending', () => {
    const decided = buildReleaseRequestView([club, makeDetailRelease({ status: 'REJECTED' })]);
    expect(decided.pending).toEqual([]);
    expect(decided.pendingTotal).toBe(0);

    const zero = buildReleaseRequestView([makeHostDetailRelease({ amount_requested: 0 })]);
    expect(zero.pending).toHaveLength(1);
    expect(zero.pendingTotal).toBe(0);
  });
});
