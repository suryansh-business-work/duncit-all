// A refilled spot's refund has a day it must be paid by, and Finance is told
// once shortly before that day. Nothing here moves money.
const remind = jest.fn();
jest.mock('@modules/finance/finance/finance.slack', () => ({
  announceBackoutRefundDue: jest.fn(),
  announceBackoutRefundReminder: (request: unknown, title: unknown) => remind(request, title),
}));

import { Types } from 'mongoose';
import { FinanceSettingsModel } from '@modules/finance/finance/finance.model';
import { PaymentModel } from '@modules/finance/payment/payment.model';
import { PodModel } from '@modules/pods/pod/pod.model';
import { BackoutRequestModel } from '../../backoutRequest.model';
import { backoutRefundDueAt, runBackoutRefundReminders, startBackoutRefundReminders } from '../../backoutRefundDue';
import { markSpotFilled, podMemberService } from '../../podMember.service';

const DAY = 86_400_000;
const inDays = (days: number) => new Date(Date.now() + days * DAY);
let seq = 0;

const payment = (status = 'SUCCESS') =>
  PaymentModel.create({
    payment_id: `pay-due-${++seq}`,
    user_name: 'Asha',
    user_email: 'asha@x.com',
    subtotal: 500,
    total: 500,
    currency_symbol: '₹',
    status,
  } as never);

const owed = async (over: Record<string, unknown> = {}) =>
  BackoutRequestModel.create({
    backout_no: `DUE-${++seq}`,
    pod_id: new Types.ObjectId(),
    user_id: new Types.ObjectId(),
    member_id: new Types.ObjectId(),
    payment_id: (await payment())._id,
    attempt_no: 1,
    status: 'SPOT_FILLED',
    refund_due_at: inDays(1),
    ...over,
  });

beforeEach(async () => {
  remind.mockClear();
  await FinanceSettingsModel.updateOne({ singleton_key: 'finance' }, { $set: { refund_processing_days: 5 } }, { upsert: true });
});

describe('the due date', () => {
  it('is the refund window guests are quoted, counted from the refill', async () => {
    const from = new Date('2026-12-01T10:00:00Z');
    expect((await backoutRefundDueAt(from)).toISOString()).toBe('2026-12-06T10:00:00.000Z');
  });

  it('is set as the spot is refilled, and only when there is money to return', async () => {
    const paid = await owed({ status: 'IN_PROCESS', refund_due_at: null });
    await markSpotFilled({}, paid, String(new Types.ObjectId()));
    expect((await BackoutRequestModel.findById(paid._id))!.refund_due_at!.getTime()).toBeGreaterThan(inDays(4.9).getTime());
    const free = await owed({ status: 'IN_PROCESS', refund_due_at: null, payment_id: null });
    await markSpotFilled({}, free, String(new Types.ObjectId()));
    expect((await BackoutRequestModel.findById(free._id))!.refund_due_at).toBeNull();
  });

  it('shows in the Finance table, which sorts by it', async () => {
    const late = await owed({ refund_due_at: inDays(9) });
    const early = await owed({ refund_due_at: inDays(2) });
    const { rows } = await podMemberService.tableBackoutRefunds({ sort: [{ field: 'refund_due_at', direction: 'ASC' }] } as never);
    expect(rows.map((row: { backout_no: string }) => row.backout_no)).toEqual([early.backout_no, late.backout_no]);
    expect(rows[0].refund_due_at).toBe(early.refund_due_at!.toISOString());
  });
});

describe('the reminder', () => {
  it('goes once for each unpaid refund due within two days or already late, with the pod title', async () => {
    const pod = await PodModel.create({
      pod_id: 'due-pod', pod_title: 'Hike', club_id: new Types.ObjectId(), pod_description: 'd', pod_type: 'PAID', pod_date_time: inDays(3), deleted_at: new Date(),
    });
    const late = await owed({ refund_due_at: inDays(-1), pod_id: pod._id });
    const near = await owed({ refund_due_at: inDays(1) });
    await owed({ refund_due_at: inDays(4) });
    await owed({ refund_processed_at: new Date() });
    await owed({ payment_id: null });
    expect(await runBackoutRefundReminders()).toBe(2);
    expect(remind.mock.calls.map(([request, title]) => [request.backout_no, title])).toEqual([
      [late.backout_no, 'Hike'],
      [near.backout_no, undefined],
    ]);
    expect(await runBackoutRefundReminders()).toBe(0);
  });

  it('says nothing about a payment refunded in full since', async () => {
    await owed({ payment_id: (await payment('REFUNDED'))._id });
    expect(await runBackoutRefundReminders()).toBe(0);
  });

  it('leaves a refund another server has just claimed', async () => {
    await owed();
    const claim = jest.spyOn(BackoutRequestModel, 'findOneAndUpdate').mockResolvedValueOnce(null as never);
    expect(await runBackoutRefundReminders()).toBe(0);
    claim.mockRestore();
    expect(remind).not.toHaveBeenCalled();
  });

  it('dates requests refilled before due dates were kept, from the refill or their last change', async () => {
    const at = new Date('2026-12-01T10:00:00Z');
    const known = await owed({ refund_due_at: null, events: [{ status: 'SPOT_FILLED', backout_count: 1, at }] });
    const unknown = await owed({ refund_due_at: null, events: [] });
    await runBackoutRefundReminders();
    expect((await BackoutRequestModel.findById(known._id))!.refund_due_at!.toISOString()).toBe('2026-12-06T10:00:00.000Z');
    expect((await BackoutRequestModel.findById(unknown._id))!.refund_due_at!.getTime()).toBe(unknown.updated_at.getTime() + 5 * DAY);
  });

  it('starts a loop that can be stopped', () => {
    const stop = startBackoutRefundReminders();
    expect(stop).toBeInstanceOf(Function);
    stop();
  });
});
