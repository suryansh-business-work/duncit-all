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
import { Types } from 'mongoose';
import { UserModel } from '@modules/access/user/user.model';
import { AppSettingsModel } from '@modules/platform/settings/settings.model';
import { BankCheckAttemptModel } from '@modules/access/verification/bankCheckAttempt.model';
import { UserVerificationModel } from '@modules/access/verification/verification.model';
import { HostModel } from '@modules/venues/host/host.model';
import { VenueModel } from '@modules/venues/venue/venue.model';
import { EcommBrandModel } from '@modules/venues/ecommBrand/ecommBrand.model';
import { ClubAdminProfileModel } from '@modules/clubs/clubAdminProfile/clubAdminProfile.model';
import { loadBankRecord } from '../../bankCheck.records';
import {
  applyRecordValidation,
  attemptStatus,
  recordBankCheckStatus,
  refreshRecordBankCheck,
  startRecordBankCheck,
} from '../../bankCheck.service';
import { bankCheckDetail, bankChecksTable } from '../../bankCheck.queries';

const ACTOR = 'a'.repeat(24);
const imps = { payout_method: 'IMPS', account_holder_name: 'Asha Rao', account_number: '123456789012', ifsc_code: 'HDFC0001234', upi_id: '' };
const validation = (patch: Record<string, string> = {}) => ({
  id: 'fav_1',
  status: 'created',
  account_status: '',
  registered_name: '',
  failure_reason: '',
  ...patch,
});
const matched = (id = 'fav_1') => validation({ id, status: 'completed', account_status: 'active', registered_name: 'ASHA RAO' });

async function seedUser(first = 'Asha') {
  const _id = new Types.ObjectId();
  await UserModel.collection.insertOne({ _id, auth: { email: `${String(_id)}@duncit.com` }, profile: { first_name: first, last_name: 'Rao' } } as never);
  return _id;
}

async function seedHost(bank: Record<string, string> = imps) {
  const user = await seedUser();
  const _id = new Types.ObjectId();
  await HostModel.collection.insertOne({ _id, user_id: user, full_name: 'Host Asha', bank_account: bank } as never);
  return { id: String(_id), user };
}

const codeOf = async (promise: Promise<unknown>) => {
  try {
    await promise;
  } catch (error) {
    return (error as GraphQLError).extensions?.code;
  }
  throw new Error('expected a refusal');
};

beforeAll(() => BankCheckAttemptModel.createIndexes());

beforeEach(() => {
  jest.clearAllMocks();
  gateway.payoutSetupGaps.mockResolvedValue([]);
  gateway.createContact.mockResolvedValue('cont_1');
  gateway.createFundAccount.mockResolvedValue('fa_1');
  gateway.createFundAccountValidation.mockResolvedValue(validation());
});

describe('loadBankRecord', () => {
  it('reads the saved account and owner of each kind of record', async () => {
    const host = await seedHost();
    expect(await loadBankRecord('HOST', host.id)).toMatchObject({ label: 'Host Asha', bank: imps });

    const owner = await seedUser();
    const venueId = new Types.ObjectId();
    await VenueModel.collection.insertOne({ _id: venueId, owner_user_id: owner, venue_name: 'The Cafe', bank_account: imps } as never);
    expect(await loadBankRecord('VENUE', String(venueId))).toMatchObject({ label: 'The Cafe', bank: imps });

    const brandId = new Types.ObjectId();
    await EcommBrandModel.collection.insertOne({
      _id: brandId,
      owner_user_id: owner,
      brand_name: 'Brand',
      account_holder_name: 'Asha Rao',
      account_number: '123456789012',
      ifsc_code: 'HDFC0001234',
    } as never);
    expect(await loadBankRecord('ECOMM_BRAND', String(brandId))).toMatchObject({
      label: 'Brand',
      bank: { payout_method: 'IMPS', account_number: '123456789012' },
    });

    const adminId = new Types.ObjectId();
    await ClubAdminProfileModel.collection.insertOne({ _id: adminId, user_id: owner, full_name: 'Club Asha', bank_account: imps } as never);
    expect(await loadBankRecord('CLUB_ADMIN', String(adminId))).toMatchObject({ label: 'Club Asha', bank: imps });
  });

  it('answers null for an invalid id, a missing record, and a venue or brand with no owner', async () => {
    expect(await loadBankRecord('HOST', 'nope')).toBeNull();
    expect(await loadBankRecord('HOST', String(new Types.ObjectId()))).toBeNull();
    expect(await loadBankRecord('CLUB_ADMIN', String(new Types.ObjectId()))).toBeNull();
    const venueId = new Types.ObjectId();
    await VenueModel.collection.insertOne({ _id: venueId, venue_name: 'Orphan' } as never);
    expect(await loadBankRecord('VENUE', String(venueId))).toBeNull();
    const brandId = new Types.ObjectId();
    await EcommBrandModel.collection.insertOne({ _id: brandId, brand_name: 'Orphan' } as never);
    expect(await loadBankRecord('ECOMM_BRAND', String(brandId))).toBeNull();
  });

  it('labels a record with no name as an empty string', async () => {
    const user = await seedUser();
    const _id = new Types.ObjectId();
    await HostModel.collection.insertOne({ _id, user_id: user, bank_account: imps } as never);
    expect((await loadBankRecord('HOST', String(_id)))?.label).toBe('');
    const owner = new Types.ObjectId();
    const venueId = new Types.ObjectId();
    await VenueModel.collection.insertOne({ _id: venueId, owner_user_id: owner } as never);
    expect((await loadBankRecord('VENUE', String(venueId)))?.label).toBe('');
    const brandId = new Types.ObjectId();
    await EcommBrandModel.collection.insertOne({ _id: brandId, owner_user_id: owner } as never);
    expect((await loadBankRecord('ECOMM_BRAND', String(brandId)))?.label).toBe('');
    const adminId = new Types.ObjectId();
    await ClubAdminProfileModel.collection.insertOne({ _id: adminId, user_id: owner } as never);
    expect((await loadBankRecord('CLUB_ADMIN', String(adminId)))?.label).toBe('');
  });
});

describe('attemptStatus', () => {
  it('reads each stored state and verdict', () => {
    expect(attemptStatus({ state: 'STARTED' })).toBe('IN_PROGRESS');
    expect(attemptStatus({ state: 'COMPLETED', verdict: 'MATCHED' })).toBe('VERIFIED');
    expect(attemptStatus({ state: 'COMPLETED', verdict: 'MISMATCH' })).toBe('NAME_MISMATCH');
    expect(attemptStatus({ state: 'COMPLETED', verdict: 'FAILED' })).toBe('FAILED');
    expect(attemptStatus({ state: 'FAILED' })).toBe('FAILED');
    expect(attemptStatus({ state: 'COMPLETED' })).toBe('COMPLETED');
  });
});

describe('recordBankCheckStatus', () => {
  it('is NOT_VERIFIED with nothing to check while the details are incomplete', async () => {
    const host = await seedHost({ payout_method: 'IMPS', account_holder_name: 'Asha Rao', account_number: '', ifsc_code: '', upi_id: '' });
    expect(await recordBankCheckStatus('HOST', host.id)).toMatchObject({ can_check: false, status: 'NOT_VERIFIED', destination_last4: '', account_holder_name: '' });
  });

  it('is NOT_VERIFIED but checkable for complete details never checked', async () => {
    const host = await seedHost();
    expect(await recordBankCheckStatus('HOST', host.id)).toMatchObject({
      can_check: true,
      status: 'NOT_VERIFIED',
      destination_last4: '9012',
      checked_at: null,
      registered_name: '',
    });
  });

  it('refuses a record that does not exist', async () => {
    expect(await codeOf(recordBankCheckStatus('HOST', String(new Types.ObjectId())))).toBe('NOT_FOUND');
  });
});

describe('startRecordBankCheck', () => {
  it('sends the ₹1 to the SAVED account, then the bank answer verifies it', async () => {
    const host = await seedHost();
    const started = await startRecordBankCheck('HOST', host.id, ACTOR);
    expect(started.status).toBe('IN_PROGRESS');
    expect(gateway.createFundAccount).toHaveBeenCalledWith('cont_1', expect.objectContaining({ account_number: '123456789012' }));

    const attempt = await BankCheckAttemptModel.findOne({ record_id: new Types.ObjectId(host.id) }).lean();
    expect(attempt).toMatchObject({ source: 'HOST', razorpay_validation_id: 'fav_1', initiated_by: new Types.ObjectId(ACTOR), record_label: 'Host Asha' });

    expect(await applyRecordValidation(matched())).toBe('APPLIED');
    expect(await recordBankCheckStatus('HOST', host.id)).toMatchObject({ status: 'VERIFIED', registered_name: 'ASHA RAO' });
    // a redelivered answer changes nothing
    expect(await applyRecordValidation(matched())).toBe('IGNORED');
  });

  it('applies an answer that comes back at once (a UPI check)', async () => {
    const host = await seedHost({ payout_method: 'UPI', account_holder_name: 'Asha Rao', account_number: '', ifsc_code: '', upi_id: 'asha@okhdfc' });
    gateway.createVpaValidation.mockResolvedValue({ contactId: 'c', fundAccountId: 'f', validation: matched('fav_upi') });
    expect((await startRecordBankCheck('HOST', host.id, ACTOR)).status).toBe('VERIFIED');
  });

  it('reads a different name at the bank as a mismatch', async () => {
    const host = await seedHost();
    gateway.createFundAccountValidation.mockResolvedValue(validation({ status: 'completed', account_status: 'active', registered_name: 'SOMEONE ELSE' }));
    expect((await startRecordBankCheck('HOST', host.id, ACTOR)).status).toBe('NAME_MISMATCH');
  });

  it('records a bank that refused the account as FAILED with its reason', async () => {
    const host = await seedHost();
    gateway.createFundAccountValidation.mockResolvedValue(validation({ status: 'failed', failure_reason: 'Account closed' }));
    const result = await startRecordBankCheck('HOST', host.id, ACTOR);
    expect(result.status).toBe('FAILED');
    expect(result.failure_reason).not.toBe('');
  });

  it('ignores an answer that is not final', async () => {
    const host = await seedHost();
    await startRecordBankCheck('HOST', host.id, ACTOR);
    expect(await applyRecordValidation(validation())).toBe('IGNORED');
    expect((await recordBankCheckStatus('HOST', host.id)).status).toBe('IN_PROGRESS');
  });

  it('is not for a member check: its answer is left to the member path', async () => {
    expect(await applyRecordValidation(matched('fav_unknown'))).toBeNull();
    const user = await seedUser();
    await BankCheckAttemptModel.create({ user_id: user, source: 'USER', payout_method: 'IMPS', destination_last4: '9012', razorpay_validation_id: 'fav_member' });
    expect(await applyRecordValidation(matched('fav_member'))).toBeNull();
  });

  it('fails the check and tells the person when Razorpay refuses', async () => {
    const host = await seedHost();
    gateway.createContact.mockRejectedValueOnce(new Error('ECONNRESET'));
    expect(await codeOf(startRecordBankCheck('HOST', host.id, ACTOR))).toBe('BANK_CHECK_FAILED');
    expect((await recordBankCheckStatus('HOST', host.id)).status).toBe('FAILED');
    // the failed one no longer blocks a retry
    expect((await startRecordBankCheck('HOST', host.id, ACTOR)).status).toBe('IN_PROGRESS');
  });

  it('refuses when bank verification is not set up, spending nothing', async () => {
    const host = await seedHost();
    gateway.payoutSetupGaps.mockResolvedValue(['razorpayx_account_number']);
    expect(await codeOf(startRecordBankCheck('HOST', host.id, ACTOR))).toBe('SERVICE_UNAVAILABLE');
    expect(gateway.createContact).not.toHaveBeenCalled();
  });

  it('refuses details that cannot be checked', async () => {
    const host = await seedHost({ payout_method: 'IMPS', account_holder_name: 'Asha Rao', account_number: '', ifsc_code: '', upi_id: '' });
    expect(await codeOf(startRecordBankCheck('HOST', host.id, ACTOR))).toBeDefined();
    expect(gateway.createContact).not.toHaveBeenCalled();
  });

  it('refuses an account that is already verified, and allows a check after the details change', async () => {
    const host = await seedHost();
    await startRecordBankCheck('HOST', host.id, ACTOR);
    await applyRecordValidation(matched());
    expect(await codeOf(startRecordBankCheck('HOST', host.id, ACTOR))).toBe('BANK_ALREADY_VERIFIED');

    await HostModel.collection.updateOne({ _id: new Types.ObjectId(host.id) }, { $set: { 'bank_account.account_number': '999999999999' } });
    expect((await recordBankCheckStatus('HOST', host.id)).status).toBe('NOT_VERIFIED');
    gateway.createFundAccountValidation.mockResolvedValue(validation({ id: 'fav_2' }));
    expect((await startRecordBankCheck('HOST', host.id, ACTOR)).status).toBe('IN_PROGRESS');
  });

  it('allows one check in flight per record', async () => {
    const host = await seedHost();
    await startRecordBankCheck('HOST', host.id, ACTOR);
    // the running check is asked about; Razorpay says it is still pending
    gateway.fetchFundAccountValidation.mockResolvedValue(validation());
    expect(await codeOf(startRecordBankCheck('HOST', host.id, ACTOR))).toBe('BANK_CHECK_IN_PROGRESS');
  });

  it('turns a lost insert race into the in-progress answer and rethrows anything else', async () => {
    const host = await seedHost();
    const create = jest.spyOn(BankCheckAttemptModel, 'create');
    create.mockRejectedValueOnce(Object.assign(new Error('dup'), { code: 11000 }) as never);
    expect(await codeOf(startRecordBankCheck('HOST', host.id, ACTOR))).toBe('BANK_CHECK_IN_PROGRESS');
    create.mockRejectedValueOnce(new Error('disk full') as never);
    await expect(startRecordBankCheck('HOST', host.id, ACTOR)).rejects.toThrow('disk full');
    create.mockRestore();
  });

  it('caps the checks of one record per day', async () => {
    const host = await seedHost();
    await AppSettingsModel.updateOne({ singleton_key: 'app' }, { $set: { bank_verification_daily_attempts: 1 } }, { upsert: true });
    gateway.createContact.mockRejectedValueOnce(new Error('down'));
    await codeOf(startRecordBankCheck('HOST', host.id, ACTOR));
    expect(await codeOf(startRecordBankCheck('HOST', host.id, ACTOR))).toBe('VERIFICATION_ATTEMPTS_EXHAUSTED');
  });
});

describe('refreshRecordBankCheck', () => {
  it('asks Razorpay about a running check and records the answer', async () => {
    const host = await seedHost();
    await startRecordBankCheck('HOST', host.id, ACTOR);
    gateway.fetchFundAccountValidation.mockResolvedValue(matched());
    expect((await refreshRecordBankCheck('HOST', host.id)).status).toBe('VERIFIED');
  });

  it('does nothing when no check is running', async () => {
    const host = await seedHost();
    expect((await refreshRecordBankCheck('HOST', host.id)).status).toBe('NOT_VERIFIED');
    expect(gateway.fetchFundAccountValidation).not.toHaveBeenCalled();
  });

  it('fails a check that never reached Razorpay once it is stale, and leaves a fresh one alone', async () => {
    const host = await seedHost();
    const user = await seedUser();
    const stale = await BankCheckAttemptModel.create({
      user_id: user,
      source: 'HOST',
      record_id: new Types.ObjectId(host.id),
      payout_method: 'IMPS',
      destination_last4: '9012',
      account_holder_name: 'Asha Rao',
      ifsc_code: 'HDFC0001234',
      destination_hash: 'h',
    });
    await refreshRecordBankCheck('HOST', host.id);
    expect((await BankCheckAttemptModel.findById(stale._id).lean())?.state).toBe('STARTED');
    await BankCheckAttemptModel.collection.updateOne({ _id: stale._id }, { $set: { created_at: new Date(Date.now() - 11 * 60 * 1000) } });
    await refreshRecordBankCheck('HOST', host.id);
    expect(await BankCheckAttemptModel.findById(stale._id).lean()).toMatchObject({ state: 'FAILED', verdict: 'FAILED' });
  });

  it('refuses a record that does not exist', async () => {
    expect(await codeOf(refreshRecordBankCheck('HOST', String(new Types.ObjectId())))).toBe('NOT_FOUND');
  });
});

describe('Finance list and details', () => {
  it('lists member and record checks with who they belong to, and filters by source', async () => {
    const host = await seedHost();
    await startRecordBankCheck('HOST', host.id, String(host.user));
    const member = await seedUser('Meera');
    await BankCheckAttemptModel.create({ user_id: member, payout_method: 'UPI', destination_last4: 'hdfc', state: 'COMPLETED', verdict: 'MATCHED', account_holder_name: 'Meera' });

    const all = await bankChecksTable({});
    expect(all.total).toBe(2);
    const row = all.rows.find((r) => r.source === 'HOST');
    expect(row).toMatchObject({ record_label: 'Host Asha', status: 'IN_PROGRESS', payout_method: 'IMPS', destination_last4: '9012', user_name: 'Asha Rao' });
    expect(all.rows.find((r) => r.source === 'USER')).toMatchObject({ status: 'VERIFIED', record_label: 'Meera Rao', record_id: null });

    const hostsOnly = await bankChecksTable({ filters: [{ field: 'source', operator: 'equals', value: 'HOST' }] } as never);
    expect(hostsOnly.rows.map((r) => r.source)).toEqual(['HOST']);
  });

  it('opens one check with its Razorpay ids and who started it', async () => {
    const host = await seedHost();
    await startRecordBankCheck('HOST', host.id, String(host.user));
    const attempt = await BankCheckAttemptModel.findOne({ source: 'HOST' }).lean();
    const detail = await bankCheckDetail(String(attempt?._id));
    expect(detail).toMatchObject({
      razorpay_contact_id: 'cont_1',
      razorpay_fund_account_id: 'fa_1',
      razorpay_validation_id: 'fav_1',
      initiated_by_name: 'Asha Rao',
      verification_status: null,
    });
  });

  it('adds the person’s verification status to a member check, and falls back for a missing actor', async () => {
    const member = await seedUser();
    await UserVerificationModel.collection.insertOne({ user_id: member, type: 'BANK_ACCOUNT', status: 'APPROVED' } as never);
    const attempt = await BankCheckAttemptModel.create({ user_id: member, payout_method: 'IMPS', destination_last4: '9012' });
    expect(await bankCheckDetail(String(attempt._id))).toMatchObject({ source: 'USER', verification_status: 'APPROVED', initiated_by_name: '' });
  });

  it('reads rows and details written before the optional fields existed', async () => {
    const bare = new Types.ObjectId();
    const actor = new Types.ObjectId();
    await UserModel.collection.insertMany([{ _id: bare }, { _id: actor, auth: { email: 'actor@duncit.com' } }] as never);
    const attemptId = new Types.ObjectId();
    await BankCheckAttemptModel.collection.insertOne({
      _id: attemptId,
      user_id: bare,
      initiated_by: actor,
      payout_method: 'IMPS',
      state: 'COMPLETED',
      created_at: new Date(),
    } as never);
    const rows = (await bankChecksTable({})).rows;
    expect(rows[0]).toMatchObject({ source: 'USER', record_id: null, record_label: '', user_name: '', user_email: '', account_holder_name: '', destination_last4: '', completed_at: null, status: 'COMPLETED' });
    const detail = await bankCheckDetail(String(attemptId));
    expect(detail).toMatchObject({ initiated_by_name: 'actor@duncit.com', account_status: '', razorpay_validation_id: '', verification_status: null });
    await BankCheckAttemptModel.collection.insertOne({ _id: new Types.ObjectId(), user_id: bare, payout_method: 'IMPS', created_at: new Date() } as never);
    expect((await bankChecksTable({})).total).toBe(2);
    // a check whose account has since been deleted still lists
    await BankCheckAttemptModel.collection.insertOne({ _id: new Types.ObjectId(), user_id: new Types.ObjectId(), payout_method: 'UPI', created_at: new Date() } as never);
    const gone = (await bankChecksTable({})).rows.filter((r) => r.user_name === '' && r.user_email === '');
    expect(gone).toHaveLength(3);
  });

  it('shows an empty list when nobody has been checked', async () => {
    expect((await bankChecksTable()).rows).toEqual([]);
  });

  it('answers null for a bad or unknown id', async () => {
    expect(await bankCheckDetail('nope')).toBeNull();
    expect(await bankCheckDetail(String(new Types.ObjectId()))).toBeNull();
  });
});
