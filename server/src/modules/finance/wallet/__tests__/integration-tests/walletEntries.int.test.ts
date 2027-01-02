jest.mock('@services/email/email.service', () => ({ sendEmail: jest.fn().mockResolvedValue(undefined) }));

import { Types } from 'mongoose';
import type { GraphQLContext } from '@context';
import { UserModel } from '@modules/access/user/user.model';
import { UserVerificationModel } from '@modules/access/verification/verification.model';
import { PaymentReleaseModel } from '@modules/finance/finance/paymentRelease.model';
import { VenueModel } from '@modules/venues/venue/venue.model';
import { WalletTransactionModel, WalletWithdrawalModel } from '../../wallet.model';
import { walletResolvers } from '../../wallet.resolver';
import { walletService } from '../../wallet.service';

/**
 * What the wallet screens read: each ledger entry described from its own
 * records, the money still held, and the payout statement behind an earning —
 * the signed-in person's only.
 */
let seq = 0;

async function seedUser() {
  seq += 1;
  return UserModel.create({ auth: { email: `ledger${seq}@x.com` }, profile: { first_name: 'Asha', last_name: 'Rao' } });
}

const ctxOf = (id: unknown) => ({ user: { id: String(id), roles: [] } }) as unknown as GraphQLContext;

const release = (over: Record<string, unknown>) => {
  seq += 1;
  return PaymentReleaseModel.create({
    release_id: `rel-entry-${seq}`,
    kind: 'HOST_PAYMENT',
    status: 'APPROVED',
    pod_id: new Types.ObjectId(),
    pod_title: 'Sunset Pod',
    beneficiary_name: 'Asha',
    beneficiary_email: 'asha@x.com',
    amount_requested: 900,
    ...over,
  });
};

const credit = (userId: Types.ObjectId, over: Record<string, unknown>) =>
  WalletTransactionModel.create({ user_id: userId, type: 'CREDIT', amount: 900, balance_after: 900, source: 'POD_COMPLETION', ...over });

const withdrawal = (userId: Types.ObjectId, over: Record<string, unknown>) => {
  seq += 1;
  return WalletWithdrawalModel.create({
    withdrawal_id: `wd-entry-${seq}`,
    user_id: userId,
    amount: 100.25,
    scheduled_for: new Date('2026-02-01'),
    ...over,
  });
};

const breakdown = { version: 2, share_amount: 1000, commission_pct: 10, commission_amount: 100 };

describe('myWalletTransactions', () => {
  it('names each entry, its status, its reference and the figures frozen on its payout', async () => {
    const user = await seedUser();
    const paidOut = await release({ host_user_id: user._id, breakdown });
    const request = await withdrawal(user._id, { status: 'PAID' });
    await credit(user._id, { release_id: paidOut.release_id, created_at: new Date('2026-01-01') });
    await credit(user._id, {
      type: 'DEBIT',
      source: 'WITHDRAWAL',
      amount: 100.25,
      withdrawal_id: request.withdrawal_id,
      created_at: new Date('2026-01-02'),
    });
    const loose = await credit(user._id, { amount: 5, created_at: new Date('2026-01-03') });

    const [noRelease, debit, earning] = await walletService.listTransactions(String(user._id));

    expect(earning).toMatchObject({
      reference: paidOut.release_id,
      status: 'CREDITED',
      pod_title: 'Sunset Pod',
      payout_kind: 'HOST_PAYMENT',
      gross_amount: 1000,
      deductions: [{ type: 'COMMISSION', pct: 10, amount: 100 }],
      has_payout_statement: true,
      commission_invoice_release_id: null,
    });
    expect(debit).toMatchObject({
      reference: request.withdrawal_id,
      status: 'PAID',
      pod_title: '',
      payout_kind: null,
      gross_amount: null,
      deductions: [],
      has_payout_statement: false,
    });
    expect(noRelease).toMatchObject({ reference: String(loose._id), status: 'CREDITED', has_payout_statement: false });
  });

  it('names the payout whose commission invoice an earning can download', async () => {
    const user = await seedUser();
    const party = { name: 'Duncit', address: '', gstin: '' };
    const invoiced = await release({
      kind: 'ECOMM_PAYMENT',
      host_user_id: user._id,
      commission_invoice: {
        invoice_no: 'DUN/2627/000001',
        issued_at: new Date('2026-04-02'),
        supplier: { ...party, gstin: '27AAAAA0000A1Z5' },
        recipient: { ...party, name: 'Acme' },
        sac: '998599',
        gst_pct: 18,
        place_of_supply: '27',
        total_amount: 118,
        taxable_amount: 100,
        gst_amount: 18,
      },
    });
    await credit(user._id, { release_id: invoiced.release_id });

    const [earning] = await walletService.listTransactions(String(user._id));

    expect(earning.commission_invoice_release_id).toBe(String(invoiced._id));
  });

  it('answers an empty ledger with no rows', async () => {
    const user = await seedUser();
    await expect(walletService.listTransactions(String(user._id))).resolves.toEqual([]);
  });
});

describe('what a wallet holds back', () => {
  it('sums the open withdrawals and the payouts still with Finance, the caller’s only', async () => {
    const user = await seedUser();
    const other = await seedUser();
    const venue = await VenueModel.collection.insertOne({ owner_user_id: user._id });
    await withdrawal(user._id, {});
    await withdrawal(user._id, { amount: 50.5 });
    await withdrawal(user._id, { amount: 999, status: 'PAID' });
    await withdrawal(other._id, { amount: 777 });
    await release({ host_user_id: user._id, status: 'PENDING', amount_requested: 200 });
    await release({ kind: 'VENUE_BILLING', venue_id: venue.insertedId, status: 'PENDING', amount_requested: 300 });
    await release({ host_user_id: other._id, status: 'PENDING', amount_requested: 5000 });
    await release({ host_user_id: user._id, status: 'APPROVED', amount_requested: 60 });

    const ctx = ctxOf(user._id);
    await expect(walletResolvers.Wallet.on_hold_amount(null, null, ctx)).resolves.toBe(150.75);
    await expect(walletResolvers.Wallet.pending_payouts_amount(null, null, ctx)).resolves.toBe(500);
  });

  it('lists the verified accounts a withdrawal may go to, masked', async () => {
    const user = await seedUser();
    const ctx = ctxOf(user._id);
    await expect(walletResolvers.Wallet.verified_payout_accounts(null, null, ctx)).resolves.toEqual([]);
    await UserVerificationModel.create({
      user_id: user._id,
      type: 'BANK_ACCOUNT',
      status: 'APPROVED',
      bank: { account_holder_name: 'Asha Rao', payout_method: 'UPI', upi_id: 'asha@okbank' },
    });
    await expect(walletResolvers.Wallet.verified_payout_accounts(null, null, ctx)).resolves.toMatchObject([
      { destination_masked: 'as***@okbank' },
    ]);
  });

  it('masks where each withdrawal was sent', async () => {
    const user = await seedUser();
    await withdrawal(user._id, { payout_method: 'UPI', upi_id: 'asha@okbank', created_at: new Date('2026-01-02') });
    await withdrawal(user._id, { payout_method: 'NEFT', account_number: '123456789012', created_at: new Date('2026-01-01') });
    const rows = await walletService.listMyWithdrawals(String(user._id));
    expect(rows.map((row) => row.destination_masked).sort()).toEqual(['XXXXXXXX9012', 'as***@okbank']);
  });

  it('refuses a caller who is not signed in', async () => {
    await expect(walletResolvers.Wallet.on_hold_amount(null, null, {} as GraphQLContext)).rejects.toThrow();
  });
});

describe('myPayoutStatementFile', () => {
  const download = (userId: unknown, transaction_id: string) =>
    walletResolvers.Query.myPayoutStatementFile(null, { transaction_id }, ctxOf(userId));

  it('draws the payout statement of the caller’s own earning, for a host and for a venue', async () => {
    const user = await seedUser();
    const host = await release({ host_user_id: user._id, breakdown });
    const venue = await release({ kind: 'VENUE_BILLING', breakdown, reviewed_at: new Date('2026-01-05'), approved_amount: 850 });
    const hostEntry = await credit(user._id, { release_id: host.release_id });
    const venueEntry = await credit(user._id, { release_id: venue.release_id, amount: 850 });

    for (const [entry, paid] of [
      [hostEntry, host],
      [venueEntry, venue],
    ] as const) {
      const file = await download(user._id, String(entry._id));
      expect(file).toMatchObject({ filename: `payout-${paid.release_id}.pdf`, mime: 'application/pdf', transaction_count: 1 });
      expect(Buffer.from(file.content_base64, 'base64').subarray(0, 4).toString()).toBe('%PDF');
    }
  });

  it('finds nothing for a bad id, someone else’s entry or an entry with no statement', async () => {
    const user = await seedUser();
    const other = await seedUser();
    const theirs = await release({ host_user_id: other._id, breakdown });
    const clubCut = await release({ kind: 'CLUB_ADMIN', host_user_id: user._id, breakdown });
    const noFigures = await release({ host_user_id: user._id });
    const entries = await Promise.all([
      credit(other._id, { release_id: theirs.release_id }),
      credit(user._id, { release_id: clubCut.release_id }),
      credit(user._id, { release_id: noFigures.release_id }),
      credit(user._id, {}),
      credit(user._id, { release_id: 'rel-gone' }),
    ]);

    for (const id of ['nope', String(new Types.ObjectId()), ...entries.map((entry) => String(entry._id))]) {
      await expect(download(user._id, id)).rejects.toMatchObject({ extensions: { code: 'NOT_FOUND' } });
    }
  });
});
