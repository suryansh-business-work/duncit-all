const gateway = {
  createContact: jest.fn(),
  createFundAccount: jest.fn(),
  createFundAccountValidation: jest.fn(),
  createVpaValidation: jest.fn(),
  fetchFundAccountValidation: jest.fn(),
  payoutSetupGaps: jest.fn(),
};

jest.mock('@modules/finance/payout/razorpayX.gateway', () => ({
  ...jest.requireActual('@modules/finance/payout/razorpayX.gateway'),
  createContact: (...a: unknown[]) => gateway.createContact(...a),
  createFundAccount: (...a: unknown[]) => gateway.createFundAccount(...a),
  createFundAccountValidation: (...a: unknown[]) => gateway.createFundAccountValidation(...a),
  createVpaValidation: (...a: unknown[]) => gateway.createVpaValidation(...a),
  fetchFundAccountValidation: (...a: unknown[]) => gateway.fetchFundAccountValidation(...a),
  payoutSetupGaps: () => gateway.payoutSetupGaps(),
}));

import { GraphQLError } from 'graphql';
import { logs } from '@observability/log';
import { Types } from 'mongoose';
import { UserModel } from '@modules/access/user/user.model';
import { AppSettingsModel } from '@modules/platform/settings/settings.model';
import { verifiedAccountsFor } from '@modules/finance/payout/payout.accounts';
import { verificationService } from '../../verification.service';
import { applyValidation, refreshBankCheck } from '../../verification.bank';
import { UserVerificationModel, VERIFICATION_TYPES } from '../../verification.model';
import { BankCheckAttemptModel } from '../../bankCheckAttempt.model';

const ADMIN = 'a'.repeat(24);
const AADHAAR = '499118665246';
const CARD = 'https://cdn.duncit.com/card.png';
const imps = { payout_method: 'IMPS', account_holder_name: 'Asha Rao', account_number: '123456789012', ifsc_code: 'HDFC0001234' };

const validation = (patch: Record<string, string> = {}) => ({
  id: 'fav_1',
  status: 'created',
  account_status: '',
  registered_name: '',
  failure_reason: '',
  ...patch,
});

async function seedUser() {
  const _id = new Types.ObjectId();
  await UserModel.collection.insertOne({ _id, auth: { email: `${String(_id)}@duncit.com` }, profile: { first_name: 'Asha' } } as never);
  return String(_id);
}

const codeOf = async (promise: Promise<unknown>) => {
  try {
    await promise;
  } catch (error) {
    return { code: (error as GraphQLError).extensions?.code, message: (error as Error).message };
  }
  throw new Error('expected a refusal');
};

const bankRow = (userId: string) => verificationService.mine(userId, 'BANK_ACCOUNT');

beforeAll(async () => {
  await Promise.all([UserVerificationModel.createIndexes(), BankCheckAttemptModel.createIndexes()]);
});

beforeEach(() => {
  jest.clearAllMocks();
  gateway.payoutSetupGaps.mockResolvedValue([]);
  gateway.createContact.mockResolvedValue('cont_1');
  gateway.createFundAccount.mockResolvedValue('fa_1');
  gateway.createFundAccountValidation.mockResolvedValue(validation());
});

describe('myVerifications types', () => {
  it('returns only the three legacy types when none are named, so old apps draw nothing unknown', async () => {
    const userId = await seedUser();
    expect((await verificationService.listForUser(userId)).map((r) => r.type)).toEqual(['IDENTITY', 'ADDRESS', 'EMAIL']);
  });

  it('returns the named types in catalogue order, with the bank attempts left', async () => {
    const userId = await seedUser();
    const rows = await verificationService.listForUser(userId, ['BANK_ACCOUNT', 'AADHAAR', 'PAN']);
    expect(rows.map((r) => r.type)).toEqual(['AADHAAR', 'PAN', 'BANK_ACCOUNT']);
    expect(rows.every((r) => r.status === 'NOT_SUBMITTED')).toBe(true);
    expect(rows[2]).toMatchObject({ bank_attempts_left: 3 });
  });

  it('gives the admin table every type', async () => {
    const userId = await seedUser();
    const page = await verificationService.tableForUser(userId);
    expect(page.rows.map((r) => r.type)).toEqual([...VERIFICATION_TYPES]);
  });
});

describe('AADHAAR', () => {
  it('keeps only the last four digits — the full number is stored nowhere', async () => {
    const userId = await seedUser();
    const row = await verificationService.submitAadhaar(userId, '4991 1866 5246', CARD);
    expect(row).toMatchObject({ type: 'AADHAAR', status: 'PENDING', aadhaar_last4: '5246', document_url: CARD });
    const stored = await UserVerificationModel.collection.findOne({ user_id: new Types.ObjectId(userId), type: 'AADHAAR' });
    expect(JSON.stringify(stored)).not.toContain(AADHAAR);
  });

  it('refuses a mistyped number and stores nothing', async () => {
    const userId = await seedUser();
    expect(await codeOf(verificationService.submitAadhaar(userId, '499118665245', CARD))).toMatchObject({ code: 'BAD_USER_INPUT' });
    expect(await UserVerificationModel.countDocuments({ user_id: new Types.ObjectId(userId) })).toBe(0);
  });

  it('refuses a submission without an uploaded card', async () => {
    const userId = await seedUser();
    expect(await codeOf(verificationService.submitAadhaar(userId, AADHAAR, 'not-a-url'))).toMatchObject({ code: 'BAD_USER_INPUT' });
  });

  it('locks while under review and once approved; a rejected one may be sent again', async () => {
    const userId = await seedUser();
    await verificationService.submitAadhaar(userId, AADHAAR, CARD);
    expect(await codeOf(verificationService.submitAadhaar(userId, AADHAAR, CARD))).toMatchObject({ code: 'VERIFICATION_UNDER_REVIEW' });

    await verificationService.review(ADMIN, userId, 'AADHAAR', 'REJECTED', 'Blurry photo');
    const again = await verificationService.submitAadhaar(userId, AADHAAR, 'https://cdn.duncit.com/card2.png');
    expect(again).toMatchObject({ status: 'PENDING', reject_reason: null });

    await verificationService.review(ADMIN, userId, 'AADHAAR', 'APPROVED');
    expect(await codeOf(verificationService.submitAadhaar(userId, AADHAAR, CARD))).toMatchObject({ code: 'VERIFICATION_ALREADY_APPROVED' });
  });
});

describe('PAN', () => {
  it('masks the PAN for the person and shows it whole to the admin', async () => {
    const userId = await seedUser();
    const mine = await verificationService.submitPan(userId, 'abcde1234f', CARD);
    expect(mine).toMatchObject({ status: 'PENDING', pan_number: '••••••234F' });
    const table = await verificationService.tableForUser(userId, { filters: [{ field: 'type', op: 'eq', value: 'PAN' }] });
    expect(table.rows[0]).toMatchObject({ pan_number: 'ABCDE1234F', details: 'ABCDE1234F' });
  });

  it('refuses a malformed PAN and stores nothing', async () => {
    const userId = await seedUser();
    expect(await codeOf(verificationService.submitPan(userId, 'ABCD12345F', CARD))).toMatchObject({ code: 'BAD_USER_INPUT' });
    expect(await UserVerificationModel.countDocuments({ user_id: new Types.ObjectId(userId) })).toBe(0);
  });
});

describe('BANK_ACCOUNT — the ₹1 check', () => {
  it('approves a matching name, logs the attempt and becomes a verified payout account', async () => {
    const userId = await seedUser();
    const started = await verificationService.submitBank(userId, imps);
    expect(started).toMatchObject({ status: 'PENDING', bank_check: { state: 'IN_PROGRESS' }, bank_attempts_left: 2 });
    expect(started.bank?.account_number).toBe('••••••••9012');
    expect(gateway.createFundAccount).toHaveBeenCalledWith('cont_1', {
      kind: 'BANK',
      name: 'Asha Rao',
      account_number: '123456789012',
      ifsc: 'HDFC0001234',
    });
    const [call] = gateway.createFundAccountValidation.mock.calls[0];
    expect(call).toMatchObject({ fundAccountId: 'fa_1' });
    expect(call.idempotencyKey).toMatch(/^kyc-[a-f0-9]{24}$/);

    expect(await applyValidation(validation({ status: 'completed', account_status: 'active', registered_name: 'MS ASHA RAO' }))).toBe('APPLIED');
    expect(await bankRow(userId)).toMatchObject({
      status: 'APPROVED',
      bank_check: { state: 'MATCHED', registered_name: 'MS ASHA RAO' },
    });
    const attempt = await BankCheckAttemptModel.findOne({ razorpay_validation_id: 'fav_1' }).lean();
    expect(attempt).toMatchObject({ state: 'COMPLETED', destination_last4: '9012', razorpay_fund_account_id: 'fa_1' });

    const accounts = await verifiedAccountsFor(userId);
    expect(accounts).toEqual([
      expect.objectContaining({ source: 'USER', payout_method: 'IMPS', account_number: '123456789012', ifsc_code: 'HDFC0001234' }),
    ]);
  });

  it('applies an answer once — a redelivered webhook changes nothing', async () => {
    const userId = await seedUser();
    await verificationService.submitBank(userId, imps);
    const answer = validation({ status: 'completed', account_status: 'active', registered_name: 'ASHA RAO' });
    expect(await applyValidation(answer)).toBe('APPLIED');
    expect(await applyValidation(answer)).toBe('IGNORED');
    expect(await applyValidation(validation({ status: 'created' }))).toBe('IGNORED');
    expect(await applyValidation(validation({ id: '' }))).toBe('IGNORED');
  });

  it('sends another name to an admin, who may approve it; never while the check is in flight', async () => {
    const userId = await seedUser();
    await verificationService.submitBank(userId, imps);
    expect(await codeOf(verificationService.review(ADMIN, userId, 'BANK_ACCOUNT', 'APPROVED'))).toMatchObject({ code: 'NOT_FOUND' });

    await applyValidation(validation({ status: 'completed', account_status: 'active', registered_name: 'VIKRAM SETH' }));
    expect(await bankRow(userId)).toMatchObject({ status: 'PENDING', bank_check: { state: 'MISMATCH', registered_name: 'VIKRAM SETH' } });
    expect(await verifiedAccountsFor(userId)).toEqual([]);

    const reviewed = await verificationService.review(ADMIN, userId, 'BANK_ACCOUNT', 'APPROVED');
    expect(reviewed).toMatchObject({ status: 'APPROVED', bank: { account_number: '123456789012' } });
    expect((await verifiedAccountsFor(userId)).map((a) => a.source)).toEqual(['USER']);
  });

  it('rejects an account the bank cannot confirm, and lets the person correct it', async () => {
    const userId = await seedUser();
    gateway.createFundAccountValidation.mockResolvedValue(validation({ status: 'failed', failure_reason: 'Invalid account number' }));
    const row = await verificationService.submitBank(userId, imps);
    expect(row).toMatchObject({ status: 'REJECTED', reject_reason: 'Invalid account number', bank_check: { state: 'FAILED' } });

    gateway.createFundAccountValidation.mockResolvedValue(validation({ id: 'fav_2' }));
    expect(await verificationService.submitBank(userId, { ...imps, account_number: '123456789099' })).toMatchObject({ status: 'PENDING' });
  });

  it('checks a UPI ID with the holder name, and keeps only the UPI half', async () => {
    const userId = await seedUser();
    gateway.createVpaValidation.mockResolvedValue({
      contactId: 'cont_9',
      fundAccountId: 'fa_9',
      validation: validation({ status: 'completed', account_status: 'active', registered_name: 'ASHA RAO' }),
    });
    const row = await verificationService.submitBank(userId, { payout_method: 'UPI', account_holder_name: 'Asha Rao', upi_id: 'asha@okhdfc', account_number: '999999999' });
    // A UPI ID is one Razorpay call (contact and VPA fund account inline), never the bank three-step.
    expect(gateway.createVpaValidation).toHaveBeenCalledWith(expect.objectContaining({ name: 'Asha Rao', upiId: 'asha@okhdfc' }));
    expect(gateway.createContact).not.toHaveBeenCalled();
    expect(gateway.createFundAccountValidation).not.toHaveBeenCalled();
    expect(row).toMatchObject({ status: 'APPROVED', bank: { payout_method: 'UPI', upi_id: 'asha@okhdfc', account_number: '' } });
  });

  it("shows Razorpay's reason for refused details, and a generic message for anything else", async () => {
    const userId = await seedUser();
    gateway.createFundAccount.mockRejectedValueOnce(
      new GraphQLError('RazorpayX rejected the request: Invalid IFSC', { extensions: { razorpay_status: 400 } })
    );
    expect(await codeOf(verificationService.submitBank(userId, imps))).toEqual({
      code: 'BANK_CHECK_FAILED',
      message: 'The bank details were refused: Invalid IFSC',
    });
    expect(await bankRow(userId)).toMatchObject({ status: 'REJECTED', bank_check: { state: 'FAILED' } });
    expect(await BankCheckAttemptModel.findOne({ user_id: new Types.ObjectId(userId) }).lean()).toMatchObject({ state: 'FAILED' });

    gateway.createContact.mockRejectedValueOnce(
      new GraphQLError('Razorpay authentication failed — check the Key ID', { extensions: { razorpay_status: 401 } })
    );
    expect(await codeOf(verificationService.submitBank(userId, imps))).toEqual({
      code: 'BANK_CHECK_FAILED',
      message: 'We could not check this account right now. Please try again later.',
    });
  });

  it('stops at the daily cap set in admin settings, without calling Razorpay', async () => {
    const userId = await seedUser();
    await AppSettingsModel.updateOne({ singleton_key: 'app' }, { $set: { bank_verification_daily_attempts: 2 } }, { upsert: true });
    gateway.createFundAccountValidation.mockResolvedValue(validation({ status: 'failed' }));
    await verificationService.submitBank(userId, imps);
    await verificationService.submitBank(userId, imps);
    gateway.createContact.mockClear();

    expect(await codeOf(verificationService.submitBank(userId, imps))).toMatchObject({ code: 'VERIFICATION_ATTEMPTS_EXHAUSTED' });
    expect(gateway.createContact).not.toHaveBeenCalled();
    expect(await bankRow(userId)).toMatchObject({ bank_attempts_left: 0 });
  });

  it('refuses a second check while one is in flight, without spending an attempt', async () => {
    const userId = await seedUser();
    await verificationService.submitBank(userId, imps);
    expect(await codeOf(verificationService.submitBank(userId, imps))).toMatchObject({ code: 'VERIFICATION_UNDER_REVIEW' });
    expect(await BankCheckAttemptModel.countDocuments({ user_id: new Types.ObjectId(userId) })).toBe(1);
  });

  it('refuses when Razorpay payouts are not set up, names the missing setting for ops, and records no attempt', async () => {
    const userId = await seedUser();
    const warn = jest.spyOn(logs.server, 'warn');
    gateway.payoutSetupGaps.mockResolvedValue(['RAZORPAYX_ACCOUNT_NUMBER']);
    expect(await codeOf(verificationService.submitBank(userId, imps))).toEqual({
      code: 'SERVICE_UNAVAILABLE',
      message: 'Bank verification is not available right now. Please try again later.',
    });
    expect(warn).toHaveBeenCalledWith('verification', 'bank-check', expect.objectContaining({ user_id: userId, missing: ['RAZORPAYX_ACCOUNT_NUMBER'] }));
    expect(gateway.createContact).not.toHaveBeenCalled();
    expect(await BankCheckAttemptModel.countDocuments({ user_id: new Types.ObjectId(userId) })).toBe(0);
    warn.mockRestore();
  });

  it('refuses incomplete details before anything is spent', async () => {
    const userId = await seedUser();
    expect(await codeOf(verificationService.submitBank(userId, { payout_method: 'IMPS', account_holder_name: 'Asha' }))).toMatchObject({
      code: 'BAD_USER_INPUT',
    });
    expect(gateway.payoutSetupGaps).not.toHaveBeenCalled();
  });

  it('fetches the answer when the person asks for the status', async () => {
    const userId = await seedUser();
    await verificationService.submitBank(userId, imps);
    gateway.fetchFundAccountValidation.mockResolvedValue(
      validation({ status: 'completed', account_status: 'active', registered_name: 'ASHA RAO' })
    );
    expect(await verificationService.refreshBank(userId)).toMatchObject({ status: 'APPROVED' });
    expect(gateway.fetchFundAccountValidation).toHaveBeenCalledWith('fav_1');

    gateway.fetchFundAccountValidation.mockClear();
    await refreshBankCheck(userId);
    expect(gateway.fetchFundAccountValidation).not.toHaveBeenCalled();
  });

  it('fails a check that never reached Razorpay once it is stale, and ignores its late answer', async () => {
    const userId = await seedUser();
    gateway.createFundAccountValidation.mockImplementationOnce(() => new Promise(() => undefined));
    void verificationService.submitBank(userId, imps);
    await new Promise((resolve) => setTimeout(resolve, 200));

    await refreshBankCheck(userId);
    expect(await bankRow(userId)).toMatchObject({ bank_check: { state: 'IN_PROGRESS' } });

    await UserVerificationModel.collection.updateOne(
      { user_id: new Types.ObjectId(userId), type: 'BANK_ACCOUNT' },
      { $set: { updated_at: new Date(Date.now() - 11 * 60 * 1000) } }
    );
    await refreshBankCheck(userId);
    expect(await bankRow(userId)).toMatchObject({ status: 'REJECTED', bank_check: { state: 'FAILED' } });

    expect(await applyValidation(validation({ id: 'fav_late', status: 'completed', account_status: 'active', registered_name: 'ASHA RAO' }))).toBe(
      'IGNORED'
    );
    expect(await bankRow(userId)).toMatchObject({ status: 'REJECTED' });
  });

  it('lets a person replace an approved bank account with a new check', async () => {
    const userId = await seedUser();
    gateway.createFundAccountValidation.mockResolvedValue(validation({ status: 'completed', account_status: 'active', registered_name: 'ASHA RAO' }));
    await verificationService.submitBank(userId, imps);
    gateway.createFundAccountValidation.mockResolvedValue(validation({ id: 'fav_2' }));
    const replaced = await verificationService.submitBank(userId, { ...imps, account_number: '555566667777' });
    expect(replaced).toMatchObject({ status: 'PENDING', bank_check: { state: 'IN_PROGRESS' } });
    expect(await verifiedAccountsFor(userId)).toEqual([]);
  });
});

describe('edge cases', () => {
  afterEach(() => jest.restoreAllMocks());

  it('refuses reviews that are not a verdict on a real submission', async () => {
    const userId = await seedUser();
    await verificationService.submitPan(userId, 'ABCDE1234F', CARD);
    expect(await codeOf(verificationService.review(ADMIN, userId, 'BOGUS', 'APPROVED'))).toMatchObject({ code: 'BAD_USER_INPUT' });
    expect(await codeOf(verificationService.review(ADMIN, userId, 'EMAIL', 'APPROVED'))).toMatchObject({ code: 'BAD_USER_INPUT' });
    expect(await codeOf(verificationService.review(ADMIN, userId, 'PAN', 'PENDING'))).toMatchObject({ code: 'BAD_USER_INPUT' });
    expect(await codeOf(verificationService.review(ADMIN, 'not-an-id', 'PAN', 'APPROVED'))).toMatchObject({ code: 'BAD_USER_INPUT' });
    expect(await verificationService.mine(userId, 'PAN')).toMatchObject({ status: 'PENDING' });
  });

  it('points a document submission for another type at its own mutation', async () => {
    const userId = await seedUser();
    expect(await codeOf(verificationService.submit(userId, 'ADDRESS', CARD))).toEqual({
      code: 'BAD_USER_INPUT',
      message: 'Use submitAddressVerification for ADDRESS',
    });
    expect(await codeOf(verificationService.submit(userId, 'PAN', CARD))).toEqual({
      code: 'BAD_USER_INPUT',
      message: 'Use the mutation for this verification type',
    });
  });

  it('reports a database failure as itself, not as "under review"', async () => {
    const userId = await seedUser();
    jest.spyOn(UserVerificationModel, 'create').mockRejectedValueOnce(new Error('connection reset'));
    await expect(verificationService.submitPan(userId, 'ABCDE1234F', CARD)).rejects.toThrow('connection reset');
  });

  it('ignores an answer when the row moved on between reading and writing it', async () => {
    const userId = await seedUser();
    await verificationService.submitBank(userId, imps);
    jest.spyOn(UserVerificationModel, 'updateOne').mockResolvedValueOnce({ modifiedCount: 0 } as never);
    expect(await applyValidation(validation({ status: 'completed', account_status: 'active', registered_name: 'ASHA RAO' }))).toBe('IGNORED');
  });

  it('shows the generic message for a network failure that is not a Razorpay answer', async () => {
    const userId = await seedUser();
    gateway.createContact.mockRejectedValueOnce(new Error('ECONNRESET'));
    expect(await codeOf(verificationService.submitBank(userId, imps))).toEqual({
      code: 'BANK_CHECK_FAILED',
      message: 'We could not check this account right now. Please try again later.',
    });
  });

  it('treats a malformed user id as nobody', async () => {
    expect(await verificationService.listForUser('not-an-id')).toEqual([]);
    await expect(refreshBankCheck('not-an-id')).resolves.toBeUndefined();
    expect(gateway.fetchFundAccountValidation).not.toHaveBeenCalled();
  });
});

it('records a rejection without a reason as no reason, not as text', async () => {
  const userId = await seedUser();
  await verificationService.submitPan(userId, 'ABCDE1234F', CARD);
  expect(await verificationService.review(ADMIN, userId, 'PAN', 'REJECTED')).toMatchObject({ status: 'REJECTED', reject_reason: null });
});
