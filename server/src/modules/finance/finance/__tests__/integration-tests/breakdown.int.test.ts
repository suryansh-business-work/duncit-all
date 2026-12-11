jest.mock('@services/email/email.service', () => ({ sendEmail: jest.fn().mockResolvedValue(undefined) }));

import { Types } from 'mongoose';
import { breakdownService, momPct } from '../../breakdown.service';
import { paymentReleaseService } from '../../paymentRelease.service';
import { PaymentReleaseModel } from '../../paymentRelease.model';
import { FinanceSettingsModel, getFinanceSettings } from '../../finance.model';
import { effectiveGstPct } from '../../gstRegistration';
import { financeResolvers } from '../../finance.resolver';
import { PodModel } from '@modules/pods/pod/pod.model';
import { VenueModel } from '@modules/venues/venue/venue.model';
import { VenueSlotModel } from '@modules/venues/venueSlot/venueSlot.model';
import { UserModel } from '@modules/access/user/user.model';
import { PaymentModel } from '@modules/finance/payment/payment.model';
import { PodMemberModel } from '@modules/pods/podMember/podMember.model';
import { TicketModel } from '@modules/pods/ticket/ticket.model';
import { PodExpenseModel } from '@modules/finance/podExpense/podExpense.model';
import { makeContext } from '@test/harness';

let seq = 0;

async function seedHost(commissionPct = 0) {
  return UserModel.create({
    auth: { email: `bhost${++seq}@x.com` },
    profile: { first_name: 'Ravi', last_name: 'Host' },
    finance: { host_commission_pct: commissionPct },
  });
}

async function seedVenue(ownerId: Types.ObjectId, commissionPct = 0) {
  return VenueModel.create({
    owner_user_id: ownerId,
    venue_name: 'Studio One',
    owner_email: `bvenue${++seq}@x.com`,
    venue_commission_pct: commissionPct,
  });
}

async function seedSlot(venue: { _id: Types.ObjectId; owner_user_id: Types.ObjectId }, price: number) {
  return VenueSlotModel.create({
    venue_id: venue._id,
    owner_user_id: venue.owner_user_id,
    start_at: new Date(),
    end_at: new Date(Date.now() + 3600_000),
    price,
    status: 'BOOKED',
  });
}

async function seedPod(hostIds: Types.ObjectId[], venueId?: Types.ObjectId, venueSlotId?: Types.ObjectId) {
  return PodModel.create({
    pod_id: `bpod-${++seq}`,
    pod_title: 'Breakdown Pod',
    pod_hosts_id: hostIds,
    club_id: new Types.ObjectId(),
    venue_id: venueId ?? null,
    venue_slot_id: venueSlotId ?? null,
    pod_description: 'desc',
    // Already over (start + the 4h tail is an hour ago): a host may complete only from shortly before the end.
    pod_date_time: new Date(Date.now() - 5 * 60 * 60 * 1000),
    pod_type: 'PAID',
  });
}

/**
 * A paid booking whose guest the host MARKED PRESENT.
 *
 * The waterfall settles on attendance, not on what was collected: money from a
 * no-show is kept but never paid out. So a payment on its own is worth nothing
 * to the engine — it needs the JOINED membership that links it, and the
 * CHECKED_IN ticket that says somebody walked through the door.
 */
async function seedPayment(podId: Types.ObjectId, total: number, gstAmount = 0) {
  const payment = await PaymentModel.create({
    payment_id: `bpay-${++seq}`,
    user_id: new Types.ObjectId(),
    user_name: 'Buyer',
    user_email: 'buyer@x.com',
    subtotal: total,
    total,
    gst_amount: gstAmount,
    // A real booking freezes the GST rate its quote was charged at.
    gst_pct: effectiveGstPct(await getFinanceSettings()),
    status: 'SUCCESS',
    pod_id: podId,
  });
  const member = await PodMemberModel.create({
    pod_id: podId,
    user_id: payment.user_id,
    status: 'JOINED',
    payment_id: payment._id,
  });
  await TicketModel.create({
    ticket_code: `T-B-${seq}`,
    membership_id: member._id,
    pod_id: podId,
    user_id: payment.user_id,
    status: 'CHECKED_IN',
    checked_in_at: new Date(),
  });
  return payment;
}

/** Host + venue + a booked ₹300 slot + one ₹1000 payment — the canonical pod. */
async function seedCanonicalPod() {
  const host = await seedHost();
  const venue = await seedVenue(host._id);
  const slot = await seedSlot(venue, 300);
  const pod = await seedPod([host._id], venue._id, slot._id);
  await seedPayment(pod._id, 1000);
  return { host, venue, pod };
}

const completeInput = (podId: Types.ObjectId) => ({
  pod_id: String(podId),
  venue_bill_amount: 0,
  evidence_media: [{ url: 'https://x.com/party.jpg' }],
});

describe('breakdownService.podFinanceBreakdown', () => {
  it('rejects an invalid id and a missing pod', async () => {
    await expect(breakdownService.podFinanceBreakdown('nope')).rejects.toThrow(/invalid pod/i);
    await expect(
      breakdownService.podFinanceBreakdown(new Types.ObjectId().toString())
    ).rejects.toThrow(/not found/i);
  });

  it('computes a LIVE breakdown (canonical ₹1000 + ₹300 booked slot)', async () => {
    const { pod } = await seedCanonicalPod();

    const view = await breakdownService.podFinanceBreakdown(String(pod._id));
    expect(view.settlement_status).toBe('LIVE');
    expect(view.frozen).toBe(false);
    expect(view.bookings_count).toBe(1);
    expect(view.collected_total).toBe(1000);
    expect(view.has_venue).toBe(true);
    expect(view.completed_at).toBeNull();
    const w = view.waterfall;
    expect(w.gst_amount).toBe(152.54);
    expect(w.platform_fee_amount).toBe(42.37);
    expect(w.pool_amount).toBe(805.09);
    // The shipped Default Deductions take a 3% club-admin cut off the pool
    // (after GST + platform fee) before the venue/host split.
    expect(w.club_admin_pct).toBe(3);
    expect(w.club_admin_amount).toBe(24.15); // 805.09 × 3%
    expect(w.venue_amount).toBe(300); // the booked slot price (Partners portal)
    expect(w.venue_commission_amount).toBe(30);
    expect(w.venue_receives).toBe(270);
    expect(w.host_amount).toBe(480.94); // the remainder (805.09 − 24.15 − 300) is the host's
    expect(w.host_commission_amount).toBe(48.09);
    expect(w.host_receives).toBe(432.85);
    expect(w.duncit_revenue).toBe(144.61); // 42.37 fee + 48.09 + 30 + 24.15 club admin
    expect(w.host_earn_pct).toBe(43.29);
  });

  it('freezes the snapshot at completion and keeps it frozen through rate changes', async () => {
    const { host, pod } = await seedCanonicalPod();

    await paymentReleaseService.completePod(completeInput(pod._id), {
      id: String(host._id),
      isAdmin: false,
    });

    // Submitting completes the pod and freezes its numbers, but the money
    // waits on Finance: the request is PENDING_APPROVAL, not SETTLED.
    let view = await breakdownService.podFinanceBreakdown(String(pod._id));
    expect(view.settlement_status).toBe('PENDING_APPROVAL');
    expect(view.frozen).toBe(true);
    expect(view.completed_at).not.toBeNull();
    expect(view.waterfall.host_receives).toBe(432.85);
    expect(view.waterfall.venue_receives).toBe(270);

    // A later rate change must NOT rewrite the frozen numbers.
    await FinanceSettingsModel.updateOne(
      { singleton_key: 'finance' },
      { $set: { platform_fee_pct: 20, default_host_commission_pct: 50 } }
    );
    view = await breakdownService.podFinanceBreakdown(String(pod._id));
    expect(view.waterfall.host_receives).toBe(432.85);
    expect(view.waterfall.duncit_revenue).toBe(144.61);
    await FinanceSettingsModel.updateOne(
      { singleton_key: 'finance' },
      { $set: { platform_fee_pct: 5, default_host_commission_pct: 10 } }
    );

    const rel = await PaymentReleaseModel.findOne({ pod_id: pod._id, kind: 'HOST_PAYMENT' });
    expect(rel!.status).toBe('PENDING');
    expect(rel!.approval_reason).toBe('');

    // Finance approving the request is what settles it, on the same frozen numbers.
    await paymentReleaseService.approveGroup(String(rel!.batch_id), new Types.ObjectId().toString());
    view = await breakdownService.podFinanceBreakdown(String(pod._id));
    expect(view.settlement_status).toBe('SETTLED');
    expect(view.frozen).toBe(true);
    expect(view.waterfall.host_receives).toBe(432.85);
    expect(view.waterfall.venue_receives).toBe(270);
  });

  it('handles a hostless, venueless, zero-collected pod (all-zero waterfall)', async () => {
    const pod = await seedPod([]);
    const view = await breakdownService.podFinanceBreakdown(String(pod._id));
    expect(view.collected_total).toBe(0);
    expect(view.has_venue).toBe(false);
    expect(view.waterfall.host_receives).toBe(0);
    expect(view.waterfall.venue_amount).toBe(0);
    expect(view.waterfall.host_earn_pct).toBe(0);
  });

  it('renders a frozen no-venue snapshot with zero venue lines and 0% earn on 0 collected', async () => {
    const host = await seedHost();
    const pod = await seedPod([host._id]); // no venue, nothing collected
    await paymentReleaseService.completePod(completeInput(pod._id), {
      id: String(host._id),
      isAdmin: false,
    });
    const view = await breakdownService.podFinanceBreakdown(String(pod._id));
    expect(view.frozen).toBe(true);
    expect(view.waterfall.venue_receives).toBe(0);
    expect(view.waterfall.host_earn_pct).toBe(0);
  });

  it('treats a v1 (no-breakdown) release as submitted but not frozen', async () => {
    const host = await seedHost();
    const pod = await seedPod([host._id]);
    await seedPayment(pod._id, 1000);
    await paymentReleaseService.create(
      {
        pod_id: String(pod._id),
        kind: 'HOST_PAYMENT',
        amount_requested: 500,
        evidence_media: [{ url: 'https://x.com/p.jpg' }],
      },
      String(host._id)
    );
    const view = await breakdownService.podFinanceBreakdown(String(pod._id));
    expect(view.settlement_status).toBe('PENDING_APPROVAL');
    expect(view.frozen).toBe(false);
    expect(view.waterfall.gst_amount).toBe(152.54); // live math
  });
});

describe('breakdownService.canViewPodBreakdown', () => {
  it('allows the pod host and the venue owner, rejects everyone else', async () => {
    const host = await seedHost();
    const owner = await seedHost();
    const venue = await seedVenue(owner._id);
    const pod = await seedPod([host._id], venue._id);

    expect(await breakdownService.canViewPodBreakdown(String(pod._id), String(host._id))).toBe(true);
    expect(await breakdownService.canViewPodBreakdown(String(pod._id), String(owner._id))).toBe(true);
    expect(
      await breakdownService.canViewPodBreakdown(String(pod._id), new Types.ObjectId().toString())
    ).toBe(false);
    expect(await breakdownService.canViewPodBreakdown('nope', String(host._id))).toBe(false);
    expect(
      await breakdownService.canViewPodBreakdown(new Types.ObjectId().toString(), String(host._id))
    ).toBe(false);

    const noVenuePod = await seedPod([host._id]);
    expect(
      await breakdownService.canViewPodBreakdown(String(noVenuePod._id), String(owner._id))
    ).toBe(false);

    // Venue referenced by the pod but since deleted → not viewable as owner.
    await VenueModel.deleteOne({ _id: venue._id });
    expect(await breakdownService.canViewPodBreakdown(String(pod._id), String(owner._id))).toBe(
      false
    );
  });
});

describe('breakdownService.potentialPodEarnings', () => {
  it('bills payable spots (total - 1) because the host seat is free', async () => {
    const host = await seedHost();
    // 30 spots at ₹1,000 bills 29 guests — the host's own seat is free.
    const p = await breakdownService.potentialPodEarnings(String(host._id), 1000, 30);
    expect(p.total_spots).toBe(30);
    expect(p.payable_spots).toBe(29);
    expect(p.waterfall.amount).toBe(29000);

    // A 1-spot pod is host-only: nothing is billable.
    const solo = await breakdownService.potentialPodEarnings(String(host._id), 1000, 1);
    expect(solo.payable_spots).toBe(0);
    expect(solo.waterfall.amount).toBe(0);

    // 0 spots means unlimited/unset — never bill -1.
    const unset = await breakdownService.potentialPodEarnings(String(host._id), 1000, 0);
    expect(unset.payable_spots).toBe(0);
    expect(unset.waterfall.amount).toBe(0);
  });

  it('previews the waterfall with commission overrides and the picked slot price', async () => {
    const host = await seedHost(20); // 20% host commission override
    const venue = await seedVenue(host._id, 5); // 5% venue commission override
    // 2 spots → 1 payable → ₹1,000 gross.
    const { waterfall: w } = await breakdownService.potentialPodEarnings(
      String(host._id),
      1000,
      2,
      String(venue._id),
      300
    );
    expect(w.host_commission_pct).toBe(20);
    expect(w.venue_commission_pct).toBe(5);
    expect(w.venue_amount).toBe(300);
    expect(w.venue_receives).toBe(285); // 300 − 5%
    expect(w.host_amount).toBe(480.94); // pool 805.09 − 3% club admin (24.15) − 300
    expect(w.host_receives).toBe(384.75); // − 20% commission
    expect(w.host_earn_pct).toBe(38.48);
  });

  it('applies the club-admin cut off the pool after GST + platform fee (into Duncit revenue)', async () => {
    const host = await seedHost();
    await FinanceSettingsModel.updateOne(
      { singleton_key: 'finance' },
      { $set: { default_club_admin_pct: 10 } },
      { upsert: true }
    );
    const { waterfall: w } = await breakdownService.potentialPodEarnings(
      String(host._id),
      1000,
      2,
      null,
      0
    );
    expect(w.club_admin_pct).toBe(10);
    expect(w.club_admin_amount).toBe(80.51); // pool 805.09 × 10%, off the top
    expect(w.host_amount).toBe(724.58); // pool − club admin (no venue)
    expect(w.host_receives).toBe(652.12); // − 10% host commission
    // Club-admin cut is folded into Duncit revenue; reconciliation still holds.
    expect(w.duncit_revenue).toBe(195.34); // 42.37 + 72.46 + 0 + 80.51
    expect(
      Math.round((w.gst_amount + w.host_receives + w.venue_receives + w.duncit_revenue) * 100) / 100
    ).toBe(1000);
  });

  it('uses defaults with no venue (venue amount ignored) and rejects bad input', async () => {
    const host = await seedHost();
    const { waterfall: w } = await breakdownService.potentialPodEarnings(
      String(host._id),
      1000,
      2,
      null,
      300
    );
    expect(w.venue_amount).toBe(0); // no venue → no venue money
    expect(w.host_amount).toBe(780.94); // whole pool less the 3% club-admin cut
    expect(w.host_receives).toBe(702.85);
    await expect(breakdownService.potentialPodEarnings(String(host._id), -5, 2)).rejects.toThrow(
      /amount/i
    );
    await expect(
      breakdownService.potentialPodEarnings(String(host._id), Number.NaN, 2)
    ).rejects.toThrow(/amount/i);
    await expect(breakdownService.potentialPodEarnings(String(host._id), 1000, -1)).rejects.toThrow(
      /spots/i
    );
    await expect(
      breakdownService.potentialPodEarnings(String(host._id), 1000, 2, 'bad-id')
    ).rejects.toThrow(/invalid venue/i);
    await expect(
      breakdownService.potentialPodEarnings(String(host._id), 1000, 2, null, -1)
    ).rejects.toThrow(/venue amount/i);
  });
});

describe('earnings summaries', () => {
  it('aggregates host lifetime/pending/this-month and venue equivalents', async () => {
    const { host, pod } = await seedCanonicalPod();
    const { releases } = await paymentReleaseService.completePod(completeInput(pod._id), {
      id: String(host._id),
      isAdmin: false,
    });

    // Completion only ASKS for the money: it is all pending, none of it earned.
    const hostWaiting = await breakdownService.hostEarningsSummary(String(host._id));
    expect(hostWaiting.lifetime_earnings).toBe(0);
    expect(hostWaiting.pending_amount).toBe(432.85);
    expect(hostWaiting.pods_completed).toBe(0);
    expect(hostWaiting.this_month_earnings).toBe(0);
    const venueWaiting = await breakdownService.venueEarningsSummary(String(host._id));
    expect(venueWaiting.lifetime_earnings).toBe(0);
    expect(venueWaiting.pending_amount).toBe(270);
    expect(venueWaiting.pods_completed).toBe(0);

    // Finance approves the request: pending becomes earned, nothing stays behind.
    await paymentReleaseService.approveGroup(
      String(releases[0]!.batch_id),
      new Types.ObjectId().toString()
    );
    const hostSummary = await breakdownService.hostEarningsSummary(String(host._id));
    expect(hostSummary.lifetime_earnings).toBe(432.85);
    expect(hostSummary.pending_amount).toBe(0);
    expect(hostSummary.pods_completed).toBe(1);
    expect(hostSummary.this_month_earnings).toBe(432.85);

    const venueSummary = await breakdownService.venueEarningsSummary(String(host._id));
    expect(venueSummary.lifetime_earnings).toBe(270);
    expect(venueSummary.pending_amount).toBe(0);
    expect(venueSummary.pods_completed).toBe(1);
  });

  it('returns zeroes for users with no releases and owners with no venues', async () => {
    const nobody = new Types.ObjectId().toString();
    const hostSummary = await breakdownService.hostEarningsSummary(nobody);
    expect(hostSummary.lifetime_earnings).toBe(0);
    expect(hostSummary.pods_completed).toBe(0);
    const venueSummary = await breakdownService.venueEarningsSummary(nobody);
    expect(venueSummary.lifetime_earnings).toBe(0);
  });
});

describe('finance resolvers (new breakdown surface)', () => {
  const Q = financeResolvers.Query as any;
  const M = financeResolvers.Mutation as any;

  it('podFinanceBreakdown: host allowed, admin allowed, stranger forbidden', async () => {
    const { host, pod } = await seedCanonicalPod();

    const asHost = await Q.podFinanceBreakdown(
      {},
      { pod_id: String(pod._id) },
      makeContext({ id: String(host._id), roles: ['USER'] })
    );
    expect(asHost.waterfall.host_receives).toBe(432.85);

    const asAdmin = await Q.podFinanceBreakdown(
      {},
      { pod_id: String(pod._id) },
      makeContext({ roles: ['FINANCE_MANAGER'] })
    );
    expect(asAdmin.pod_id).toBe(String(pod._id));

    await expect(
      Q.podFinanceBreakdown({}, { pod_id: String(pod._id) }, makeContext({ roles: ['USER'] }))
    ).rejects.toThrow(/host, venue owner, or an admin/i);
  });

  it('potentialPodEarnings + summaries + venue payouts resolve for the signed-in user', async () => {
    const host = await seedHost();
    const ctx = makeContext({ id: String(host._id), roles: ['USER'] });
    // 2 spots → 1 payable (host's seat is free) → ₹1,000 gross.
    const p = await Q.potentialPodEarnings({}, { pod_amount: 1000, no_of_spots: 2 }, ctx);
    expect(p.payable_spots).toBe(1);
    expect(p.waterfall.host_receives).toBe(702.85); // no venue → pool − 3% club admin − 10%

    expect((await Q.myHostEarningsSummary({}, {}, ctx)).lifetime_earnings).toBe(0);
    expect((await Q.myVenueEarningsSummary({}, {}, ctx)).lifetime_earnings).toBe(0);
    expect(await Q.myVenuePayouts({}, {}, ctx)).toEqual([]);
  });

  // The Onboarding console's Review Host dialog seeds its commission field from
  // this, so onboarding roles must be able to read it WITHOUT being handed
  // financeSettings (business GSTIN, invoice branding, payout config).
  it('defaultHostCommissionPct is readable by onboarding review roles but not by a plain user', async () => {
    await FinanceSettingsModel.updateOne(
      { singleton_key: 'finance' },
      { $set: { default_host_commission_pct: 17 } },
      { upsert: true }
    );

    for (const role of ['ONBOARDING_MANAGER', 'ZONAL_ADMIN', 'CITY_ADMIN', 'FINANCE_MANAGER']) {
      expect(await Q.defaultHostCommissionPct({}, {}, makeContext({ roles: [role] }))).toBe(17);
    }

    await expect(
      Q.defaultHostCommissionPct({}, {}, makeContext({ roles: ['USER'] }))
    ).rejects.toThrow(/access denied/i);
    // Reading the default must not become a way in to the rest of finance.
    await expect(
      Q.financeSettings({}, {}, makeContext({ roles: ['ONBOARDING_MANAGER'] }))
    ).rejects.toThrow(/access denied/i);
  });

  it('financeDashboardStats requires a finance role', async () => {
    await expect(Q.financeDashboardStats({}, {}, makeContext({ roles: ['USER'] }))).rejects.toThrow(
      /access denied/i
    );
    const stats = await Q.financeDashboardStats({}, {}, makeContext({ roles: ['FINANCE_MANAGER'] }));
    expect(stats.currency_symbol).toBeTruthy();
  });

  it('setHostDeductions validates role, id, range, and persists the commission override', async () => {
    const host = await seedHost();
    const admin = makeContext({ roles: ['FINANCE_MANAGER'] });

    await expect(
      M.setHostDeductions(
        {},
        { user_id: String(host._id), host_commission_pct: 15 },
        makeContext({ roles: ['USER'] })
      )
    ).rejects.toThrow(/access denied/i);
    await expect(
      M.setHostDeductions({}, { user_id: 'bad', host_commission_pct: 15 }, admin)
    ).rejects.toThrow(/invalid user/i);
    await expect(
      M.setHostDeductions({}, { user_id: String(host._id), host_commission_pct: 150 }, admin)
    ).rejects.toThrow(/host_commission_pct/i);
    await expect(
      M.setHostDeductions({}, { user_id: String(host._id), host_commission_pct: Number.NaN }, admin)
    ).rejects.toThrow(/host_commission_pct/i);
    await expect(
      M.setHostDeductions({}, { user_id: new Types.ObjectId().toString(), host_commission_pct: 15 }, admin)
    ).rejects.toThrow(/not found/i);

    await M.setHostDeductions({}, { user_id: String(host._id), host_commission_pct: 15 }, admin);
    const updated = await UserModel.findById(host._id).select('finance');
    expect(updated?.finance?.host_commission_pct).toBe(15);
  });
});

describe('momPct', () => {
  it('covers growth-from-zero, flat-zero, and real deltas', () => {
    expect(momPct(0, 0)).toBe(0);
    expect(momPct(50, 0)).toBe(100);
    expect(momPct(150, 100)).toBe(50);
    expect(momPct(50, 100)).toBe(-50);
  });
});

describe('paymentReleaseService.listMineVenue', () => {
  it('lists venue payouts for an owner, empty for strangers and bad ids', async () => {
    const { host, pod } = await seedCanonicalPod();
    await paymentReleaseService.completePod(completeInput(pod._id), {
      id: String(host._id),
      isAdmin: false,
    });

    const mine = await paymentReleaseService.listMineVenue(String(host._id));
    expect(mine.length).toBeGreaterThanOrEqual(1);
    expect(mine[0]!.kind).toBe('VENUE_BILLING');

    expect(await paymentReleaseService.listMineVenue(new Types.ObjectId().toString())).toEqual([]);
    expect(await paymentReleaseService.listMineVenue('bad-id')).toEqual([]);
  });
});

describe('breakdownService.dashboardStats', () => {
  it('aggregates revenue/GST/Duncit/pending/completed with month-over-month deltas', async () => {
    const { host, venue, pod } = await seedCanonicalPod();
    await PaymentModel.updateMany({ pod_id: pod._id }, { $set: { gst_amount: 152.54 } });
    void venue;
    await paymentReleaseService.completePod(completeInput(pod._id), {
      id: String(host._id),
      isAdmin: false,
    });
    // Completion leaves both releases (host 432.85 + venue 270) waiting on
    // Finance: the dashboard counts them as pending, not as paid.
    const hostRel = await PaymentReleaseModel.findOne({ pod_id: pod._id, kind: 'HOST_PAYMENT' });
    expect(hostRel!.status).toBe('PENDING');
    const waiting = await breakdownService.dashboardStats();
    expect(waiting.pending_payouts.total).toBe(702.85);
    expect(waiting.pending_payouts.this_month).toBe(702.85);
    expect(waiting.completed_payouts.total).toBe(0);
    expect(waiting.duncit_revenue.total).toBe(0);

    await paymentReleaseService.approveGroup(
      String(hostRel!.batch_id),
      new Types.ObjectId().toString()
    );

    // What Duncit itself spent to put this pod on: one bill dated this month,
    // one dated last month. Pod spend is dated by when the money LEFT, so the
    // second belongs to last month however late the row was typed.
    const spentLastMonth = new Date();
    spentLastMonth.setMonth(spentLastMonth.getMonth() - 1, 15);
    await PodExpenseModel.create([
      {
        expense_id: `pex_int_${++seq}a`,
        pod_id: pod._id,
        date: new Date(),
        category: 'VENUE_RENT',
        amount: 300,
      },
      {
        expense_id: `pex_int_${++seq}b`,
        pod_id: pod._id,
        date: spentLastMonth,
        category: 'REFRESHMENTS',
        amount: 120,
      },
    ]);

    let stats = await breakdownService.dashboardStats();
    expect(stats.total_revenue.total).toBeGreaterThanOrEqual(1000);
    expect(stats.total_revenue.this_month).toBeGreaterThanOrEqual(1000);
    expect(stats.gst_collected.this_month).toBeGreaterThanOrEqual(152.54);
    expect(stats.duncit_revenue.this_month).toBeGreaterThanOrEqual(144.61);
    // Both payouts (host 432.85 + venue 270) are paid once approved.
    expect(stats.completed_payouts.this_month).toBeGreaterThanOrEqual(702.85);
    expect(stats.pending_payouts.total).toBe(0);
    // Nothing last month yet → +100% growth branch.
    expect(stats.total_revenue.mom_change_pct).toBe(100);
    expect(stats.pod_expenses.total).toBe(420);
    expect(stats.pod_expenses.this_month).toBe(300);
    expect(stats.pod_expenses.last_month).toBe(120);

    // Move the approval into last month → last-month>0 delta branch.
    const lastMonth = new Date();
    lastMonth.setMonth(lastMonth.getMonth() - 1, 15);
    await PaymentReleaseModel.updateOne({ _id: hostRel!._id }, { $set: { reviewed_at: lastMonth } });
    stats = await breakdownService.dashboardStats();
    expect(stats.completed_payouts.last_month).toBeGreaterThanOrEqual(432.85);
    expect(stats.duncit_revenue.last_month).toBeGreaterThanOrEqual(144.61);
  });
});
