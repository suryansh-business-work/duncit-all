jest.mock('@services/email/email.service', () => ({ sendEmail: jest.fn().mockResolvedValue(undefined) }));

import { Types } from 'mongoose';
import { walletService, nextPayoutDate } from '../../wallet.service';
import { WalletModel, WalletTransactionModel, WalletWithdrawalModel } from '../../wallet.model';
import { paymentReleaseService } from '@modules/finance/finance/paymentRelease.service';
import { FinanceSettingsModel } from '@modules/finance/finance/finance.model';
import { PaymentReleaseModel } from '@modules/finance/finance/paymentRelease.model';
import { PodModel } from '@modules/pods/pod/pod.model';
import { UserModel } from '@modules/access/user/user.model';
import { UserVerificationModel } from '@modules/access/verification/verification.model';
import { myPayoutAccounts } from '../../withdrawal.account';

let seq = 0;
async function seedHost() {
  return UserModel.create({
    auth: { email: `host${++seq}@x.com` },
    profile: { first_name: 'Asha', last_name: 'Host' },
  });
}
async function seedPod(hostId: Types.ObjectId) {
  return PodModel.create({
    pod_id: `pod-${++seq}`,
    pod_title: 'Sunset Pod',
    pod_hosts_id: [hostId],
    club_id: new Types.ObjectId(),
    pod_description: 'd',
    pod_date_time: new Date(),
    pod_type: 'PAID',
  });
}
async function seedHostRelease(hostId: Types.ObjectId, podId: Types.ObjectId, amount: number) {
  const doc = await PaymentReleaseModel.create({
    release_id: `rel-${++seq}`,
    kind: 'HOST_PAYMENT',
    status: 'PENDING',
    pod_id: podId,
    pod_title: 'Sunset Pod',
    host_user_id: hostId,
    beneficiary_name: 'Asha',
    beneficiary_email: 'asha@x.com',
    amount_requested: amount,
  });
  return { id: String(doc._id), release_id: doc.release_id };
}

describe('nextPayoutDate', () => {
  it('returns now for IMMEDIATE and a future date for scheduled modes', () => {
    const now = new Date('2026-06-15T10:00:00');
    expect(nextPayoutDate('IMMEDIATE', 1, '18:00', now)).toEqual(now);
    const weekly = nextPayoutDate('WEEKLY', 1, '18:00', now); // next Monday
    expect(weekly.getDay()).toBe(1);
    expect(weekly.getTime()).toBeGreaterThan(now.getTime());
    const monthEnd = nextPayoutDate('MONTH_END', 1, '18:00', now);
    expect(monthEnd.getMonth()).toBe(5); // June (0-based)
    expect(monthEnd.getDate()).toBe(30);
  });
});

describe('wallet credit on pod-payout approval', () => {
  it('credits a payout that names no release each time, with the usual reason', async () => {
    const host = await seedHost();
    await walletService.creditPodPayout(String(host._id), 250.5, {});
    await walletService.creditPodPayout(String(host._id), 100, {});
    expect(await WalletTransactionModel.find({ user_id: host._id }).sort({ _id: 1 }).lean()).toMatchObject([
      { type: 'CREDIT', amount: 250.5, balance_after: 250.5, source: 'POD_COMPLETION', reason: 'Pod completion payout', pod_id: null, release_id: null },
      { type: 'CREDIT', amount: 100, balance_after: 350.5 },
    ]);
  });

  it('credits the host wallet once when a HOST_PAYMENT release is approved', async () => {
    const host = await seedHost();
    const pod = await seedPod(host._id);
    const rel = await seedHostRelease(host._id, pod._id, 1500);

    let wallet = await walletService.getMyWallet(String(host._id));
    expect(wallet.balance).toBe(0);

    await paymentReleaseService.review(rel.id, { status: 'APPROVED', approval_type: 'FULL' }, new Types.ObjectId().toString());
    wallet = await walletService.getMyWallet(String(host._id));
    expect(wallet.balance).toBe(1500);

    const txns = await walletService.listTransactions(String(host._id));
    expect(txns).toHaveLength(1);
    expect(txns[0].type).toBe('CREDIT');
    expect(txns[0].source).toBe('POD_COMPLETION');

    // Idempotent: a re-credit for the same release_id does nothing.
    await walletService.creditPodPayout(String(host._id), 1500, { release_id: rel.release_id });
    expect((await walletService.getMyWallet(String(host._id))).balance).toBe(1500);
  });
});

/** The person's own ₹1-checked account, approved — the only kind a withdrawal may pay. */
async function verifyBank(userId: Types.ObjectId, bank: Record<string, string>) {
  await UserVerificationModel.create({
    user_id: userId,
    type: 'BANK_ACCOUNT',
    status: 'APPROVED',
    bank: { account_holder_name: 'Asha Host', ...bank },
  });
}

describe('withdrawals', () => {
  async function fund(amount: number, bank: Record<string, string> = { payout_method: 'UPI', upi_id: 'a@upi' }) {
    const host = await seedHost();
    await WalletModel.create({ user_id: host._id, balance: amount, currency_symbol: '₹' });
    await verifyBank(host._id, bank);
    return host;
  }

  it('requests a withdrawal that debits the wallet and is scheduled', async () => {
    const host = await fund(2000, { payout_method: 'UPI', upi_id: 'asha@upi' });
    const w = await walletService.requestWithdrawal(String(host._id), {
      amount: 1200,
      payout_method: 'UPI',
      upi_id: 'asha@upi',
    });
    expect(w.status).toBe('PENDING');
    expect(w.amount).toBe(1200);
    expect(w.scheduled_for).toBeTruthy();
    expect((await walletService.getMyWallet(String(host._id))).balance).toBe(800);
  });

  it('pays a picked verified account with the details from the record, not the request', async () => {
    const host = await fund(3000, { payout_method: 'IMPS', account_number: '123456789012', ifsc_code: 'HDFC0001234' });
    const [account] = await myPayoutAccounts(String(host._id));
    expect(account).toMatchObject({ source: 'USER', payout_method: 'IMPS', destination_masked: 'XXXXXXXX9012 · HDFC0001234' });

    const w = await walletService.requestWithdrawal(String(host._id), {
      amount: 1500,
      payout_method: 'NEFT',
      account_id: account.id,
      // Typed details are ignored once an account is picked.
      account_number: '999999999999',
      upi_id: 'someone@upi',
    });
    const saved = await WalletWithdrawalModel.findById(w.id).lean();
    expect(saved).toMatchObject({
      payout_method: 'NEFT',
      account_holder_name: 'Asha Host',
      account_number: '123456789012',
      ifsc_code: 'HDFC0001234',
      upi_id: '',
    });
  });

  it('pays an older app that sends only the bank number and IFSC to the verified account, by the way it was verified', async () => {
    const host = await fund(3000, { payout_method: 'IMPS', account_number: '123456789012', ifsc_code: 'HDFC0001234' });
    const w = await walletService.requestWithdrawal(String(host._id), { amount: 1500, account_number: '123456789012', ifsc_code: 'HDFC0001234' });
    expect(await WalletWithdrawalModel.findById(w.id).lean()).toMatchObject({
      payout_method: 'IMPS',
      account_holder_name: 'Asha Host',
      account_number: '123456789012',
    });
  });

  it('refuses an account that is not verified, and spends nothing', async () => {
    const host = await fund(3000, { payout_method: 'UPI', upi_id: 'mine@upi' });
    await expect(
      walletService.requestWithdrawal(String(host._id), { amount: 1500, payout_method: 'UPI', upi_id: 'other@upi' })
    ).rejects.toMatchObject({ extensions: { code: 'PAYOUT_ACCOUNT_NOT_VERIFIED' } });
    await expect(
      walletService.requestWithdrawal(String(host._id), { amount: 1500, payout_method: 'UPI', account_id: 'USER:000000000000000000000000' })
    ).rejects.toMatchObject({ extensions: { code: 'PAYOUT_ACCOUNT_NOT_VERIFIED' } });
    // A verification that is still pending is not a verified account.
    const pending = await seedHost();
    await WalletModel.create({ user_id: pending._id, balance: 3000, currency_symbol: '₹' });
    await UserVerificationModel.create({ user_id: pending._id, type: 'BANK_ACCOUNT', status: 'PENDING', bank: { payout_method: 'UPI', upi_id: 'p@upi' } });
    await expect(
      walletService.requestWithdrawal(String(pending._id), { amount: 1500, payout_method: 'UPI', upi_id: 'p@upi' })
    ).rejects.toMatchObject({ extensions: { code: 'PAYOUT_ACCOUNT_NOT_VERIFIED' } });
    expect((await walletService.getMyWallet(String(host._id))).balance).toBe(3000);
    expect(await WalletWithdrawalModel.countDocuments({})).toBe(0);
  });

  it("dates a request by the person's own cycle, and by Duncit's for their role otherwise", async () => {
    await FinanceSettingsModel.deleteMany({});
    await FinanceSettingsModel.create({ host_payout_mode: 'WEEKLY', venue_payout_mode: 'MONTH_END', payout_day_of_week: 1, payout_time: '18:00' });
    const host = await fund(5000);
    let wallet = await walletService.getMyWallet(String(host._id));
    expect(wallet).toMatchObject({ payout_mode: 'WEEKLY', payout_mode_choice: null, default_payout_mode: 'WEEKLY' });

    wallet = await walletService.setMyPayoutCycle(String(host._id), 'MONTH_END');
    expect(wallet).toMatchObject({ payout_mode: 'MONTH_END', payout_mode_choice: 'MONTH_END', default_payout_mode: 'WEEKLY' });
    const w = await walletService.requestWithdrawal(String(host._id), { amount: 1200, payout_method: 'UPI', upi_id: 'a@upi' });
    const due = new Date(w.scheduled_for);
    expect(new Date(due.getFullYear(), due.getMonth(), due.getDate() + 1).getDate()).toBe(1); // last day of a month

    // Back to Duncit's default.
    expect(await walletService.setMyPayoutCycle(String(host._id), null)).toMatchObject({ payout_mode: 'WEEKLY', payout_mode_choice: null });

    // A venue owner follows the venue cycle.
    const owner = await fund(2000);
    await UserModel.updateOne({ _id: owner._id }, { $set: { 'metadata.role_keys': ['VENUE_OWNER'] } });
    expect(await walletService.getMyWallet(String(owner._id))).toMatchObject({ payout_mode: 'MONTH_END', withdrawer_role: 'VENUE_OWNER' });
    await FinanceSettingsModel.deleteMany({});
  });

  /*
    Two floors sit in front of the balance check, both from Finance >
    Withdrawal Settings: a Host cannot withdraw until the WALLET reaches the
    minimum, and cannot withdraw an AMOUNT below it. Every case here funds
    above that floor so the rule being tested is the one that fails.
  */
  it('blocks a withdrawal under the role minimum, on the balance and on the amount', async () => {
    const poor = await fund(500);
    await expect(
      walletService.requestWithdrawal(String(poor._id), { amount: 400, payout_method: 'UPI', upi_id: 'a@upi' })
    ).rejects.toThrow(/balance reaches/i);

    const host = await fund(1500);
    await expect(
      walletService.requestWithdrawal(String(host._id), { amount: 400, payout_method: 'UPI', upi_id: 'a@upi' })
    ).rejects.toThrow(/minimum withdrawal/i);
  });

  it('blocks overdraw and missing account details', async () => {
    const host = await fund(1500);
    await expect(
      walletService.requestWithdrawal(String(host._id), { amount: 1900, payout_method: 'UPI', upi_id: 'a@upi' })
    ).rejects.toThrow(/insufficient/i);
    await expect(
      walletService.requestWithdrawal(String(host._id), { amount: 1100, payout_method: 'UPI' })
    ).rejects.toThrow(/choose the account/i);
  });

  it('rejecting a withdrawal refunds the wallet; paying it does not', async () => {
    const host = await fund(5000);
    const reject = await walletService.requestWithdrawal(String(host._id), { amount: 1400, payout_method: 'UPI', upi_id: 'a@upi' });
    expect((await walletService.getMyWallet(String(host._id))).balance).toBe(3600);

    await walletService.reviewWithdrawal(reject.id, 'REJECTED', 'Bad account', new Types.ObjectId().toString());
    expect((await walletService.getMyWallet(String(host._id))).balance).toBe(5000);

    const pay = await walletService.requestWithdrawal(String(host._id), { amount: 1300, payout_method: 'UPI', upi_id: 'a@upi' });
    const paid = await walletService.reviewWithdrawal(pay.id, 'PAID', undefined, new Types.ObjectId().toString());
    expect(paid.status).toBe('PAID');
    expect(paid.paid_at).toBeTruthy();
    expect((await walletService.getMyWallet(String(host._id))).balance).toBe(3700);
  });

  it('serves the withdrawalRequestsTable page with search, filter, sort and paging', async () => {
    const a = await fund(4000, { payout_method: 'UPI', upi_id: 'alpha@upi' });
    const b = await fund(4000, { payout_method: 'UPI', upi_id: 'beta@upi' });
    const c = await fund(4000, { payout_method: 'UPI', upi_id: 'gamma@upi' });
    // Every amount clears the ₹1000 role minimum — the ordering being tested
    // is the table's, not the withdrawal rule's.
    await walletService.requestWithdrawal(String(a._id), { amount: 3000, payout_method: 'UPI', upi_id: 'alpha@upi' });
    await walletService.requestWithdrawal(String(b._id), { amount: 2000, payout_method: 'UPI', upi_id: 'beta@upi' });
    const paid = await walletService.requestWithdrawal(String(c._id), { amount: 1000, payout_method: 'UPI', upi_id: 'gamma@upi' });
    await walletService.reviewWithdrawal(paid.id, 'PAID', undefined, null);

    // Plain envelope with the clamp defaults (created_at desc).
    const all = await walletService.withdrawalsTable();
    expect(all.total).toBe(3);
    expect(all.page).toBe(1);
    expect(all.page_size).toBe(25);

    // Search spans the payout account fields.
    const byUpi = await walletService.withdrawalsTable({ search: 'alpha' });
    expect(byUpi.rows.map((w) => w.upi_id)).toEqual(['alpha@upi']);
    expect(byUpi.total).toBe(1);

    // ...and the payment ids: the RazorpayX payout id and the bank's UTR.
    await WalletWithdrawalModel.updateOne(
      { _id: paid.id },
      { $set: { payout: { status: 'PAID', razorpay_payout_id: 'pout_Gamma123', utr: 'UTR998877', attempt: 1 } } }
    );
    const byPayout = await walletService.withdrawalsTable({ search: 'pout_gamma' });
    expect(byPayout.rows.map((w) => w.upi_id)).toEqual(['gamma@upi']);
    expect(byPayout.rows[0]).toMatchObject({ razorpay_payout_id: 'pout_Gamma123', payout_utr: 'UTR998877' });
    expect((await walletService.withdrawalsTable({ search: 'UTR998877' })).rows.map((w) => w.upi_id)).toEqual(['gamma@upi']);

    // Status enum filter narrows (the old UI's ToggleButtonGroup).
    const pending = await walletService.withdrawalsTable({
      filters: [{ field: 'status', op: 'eq', value: 'PENDING' }],
    });
    expect(pending.rows.map((w) => w.upi_id).sort((x, y) => x.localeCompare(y))).toEqual([
      'alpha@upi',
      'beta@upi',
    ]);

    // Allowlisted sort + paging keep the total.
    const asc = await walletService.withdrawalsTable({ sort_by: 'amount', sort_dir: 'asc' });
    expect(asc.rows.map((w) => w.amount)).toEqual([1000, 2000, 3000]);
    const page2 = await walletService.withdrawalsTable({ sort_by: 'amount', sort_dir: 'asc', page: 2, page_size: 1 });
    expect(page2.rows.map((w) => w.amount)).toEqual([2000]);
    expect(page2.total).toBe(3);
    expect(page2.page).toBe(2);
    expect(page2.page_size).toBe(1);
  });

  it('validates the review (reason required, only pending)', async () => {
    const host = await fund(3000);
    const w = await walletService.requestWithdrawal(String(host._id), { amount: 1200, payout_method: 'UPI', upi_id: 'a@upi' });
    await expect(walletService.reviewWithdrawal(w.id, 'REJECTED', '', null)).rejects.toThrow(/reason is required/i);
    await walletService.reviewWithdrawal(w.id, 'PAID', undefined, null);
    await expect(walletService.reviewWithdrawal(w.id, 'PAID', undefined, null)).rejects.toThrow(/only pending/i);
  });

  afterAll(async () => {
    await FinanceSettingsModel.deleteMany({});
  });
});
