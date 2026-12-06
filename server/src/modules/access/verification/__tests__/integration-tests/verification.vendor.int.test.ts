const sandbox = { verifyPan: jest.fn(), request: jest.fn(), verify: jest.fn() };
const cashfree = { verifyPan: jest.fn() };

jest.mock('../../kycVendor/sandbox.adapter', () => ({
  clearSandboxTokens: jest.fn(),
  sandboxAdapter: {
    vendor: 'SANDBOX',
    verifyPan: (...a: unknown[]) => sandbox.verifyPan(...a),
    aadhaarOtp: { request: (...a: unknown[]) => sandbox.request(...a), verify: (...a: unknown[]) => sandbox.verify(...a) },
  },
}));
jest.mock('../../kycVendor/cashfree.adapter', () => ({
  cashfreeAdapter: { vendor: 'CASHFREE', verifyPan: (...a: unknown[]) => cashfree.verifyPan(...a) },
}));

import { GraphQLError } from 'graphql';
import { Types } from 'mongoose';
import { UserModel } from '@modules/access/user/user.model';
import { AppSettingsModel } from '@modules/platform/settings/settings.model';
import { EnvEntryModel } from '@modules/platform/envEntry/envEntry.model';
import { HostLeadModel } from '@modules/crm/crm/crm.model';
import { crmLeadVerifications } from '@modules/crm/leadUserMatch/leadVerifications';
import { verificationService } from '../../verification.service';
import { UserVerificationModel } from '../../verification.model';
import { VerificationLogModel } from '../../verificationLog.model';
import { getVerificationSettings, updateVerificationSettings } from '../../verification.settings';
import { logVerification, toLogPub, verificationLogsTable } from '../../verificationLog.service';
import { logs } from '@observability/log';
import { MAX_WRONG_OTPS } from '../../verification.vendor';
import { KycVendorError } from '../../kycVendor/kycVendor.types';

const ADMIN = 'a'.repeat(24);
const AADHAAR = '499118665246';
const CARD = 'https://cdn.duncit.com/pan.png';

async function seedUser(profile: Record<string, unknown> = { first_name: 'Asha', last_name: 'Rao' }) {
  const _id = new Types.ObjectId();
  await UserModel.collection.insertOne({ _id, auth: { email: `${String(_id)}@duncit.com` }, profile } as never);
  return String(_id);
}

const sandboxKeys = (config: Record<string, unknown> = { api_key: 'key_test_1', api_secret: 'secret_1', test_mode: true }) =>
  EnvEntryModel.create({ name: 'Sandbox test', category: 'SANDBOX_KYC', is_default: true, is_active: true, config });

const useVendor = (kyc_vendor: string, kyc_vendor_daily_attempts = 3) =>
  AppSettingsModel.updateOne({ singleton_key: 'app' }, { $set: { kyc_vendor, kyc_vendor_daily_attempts } }, { upsert: true });

const refusal = async (promise: Promise<unknown>) => {
  try {
    await promise;
  } catch (error) {
    return { code: (error as GraphQLError).extensions?.code, field: (error as GraphQLError).extensions?.field, message: (error as Error).message };
  }
  throw new Error('expected a refusal');
};

const logsOf = (userId: string) => VerificationLogModel.find({ user_id: new Types.ObjectId(userId) }).sort({ created_at: 1, _id: 1 }).lean();

beforeAll(() => Promise.all([UserVerificationModel.createIndexes(), VerificationLogModel.createIndexes()]));

beforeEach(() => {
  jest.clearAllMocks();
});

describe('verification settings', () => {
  it('starts on a manual review with both caps at 3 and no vendor configured', async () => {
    const settings = await getVerificationSettings();
    expect(settings).toMatchObject({ kyc_vendor: 'NONE', kyc_vendor_daily_attempts: 3, bank_verification_daily_attempts: 3 });
    expect(settings.vendors).toEqual([
      { vendor: 'SANDBOX', configured: false, test_mode: false, aadhaar_otp: true },
      { vendor: 'CASHFREE', configured: false, test_mode: false, aadhaar_otp: false },
      { vendor: 'SUREPASS', configured: false, test_mode: false, aadhaar_otp: true },
    ]);
  });

  it('refuses a vendor whose keys are not in Tech > Environment, and an unknown mode', async () => {
    expect(await refusal(updateVerificationSettings(ADMIN, { kyc_vendor: 'SANDBOX' }))).toMatchObject({ code: 'BAD_USER_INPUT', field: 'kyc_vendor' });
    expect(await refusal(updateVerificationSettings(ADMIN, { kyc_vendor: 'DIGILOCKER' }))).toMatchObject({ field: 'kyc_vendor' });
    expect((await getVerificationSettings()).kyc_vendor).toBe('NONE');
  });

  it('switches a configured vendor on, saves the caps and logs each change with old and new values', async () => {
    await sandboxKeys();
    const saved = await updateVerificationSettings(ADMIN, { kyc_vendor: 'SANDBOX', kyc_vendor_daily_attempts: 5, bank_verification_daily_attempts: 3 });
    expect(saved).toMatchObject({ kyc_vendor: 'SANDBOX', kyc_vendor_daily_attempts: 5, bank_verification_daily_attempts: 3 });
    expect(saved.vendors[0]).toEqual({ vendor: 'SANDBOX', configured: true, test_mode: true, aadhaar_otp: true });
    const lines = await VerificationLogModel.find({ action: 'SETTINGS' }).lean();
    // The bank cap did not change, so it leaves no line.
    expect(lines.map((l) => l.message).sort()).toEqual(['kyc_vendor: NONE → SANDBOX', 'kyc_vendor_daily_attempts: 3 → 5']);
    expect(lines.every((l) => String(l.actor_id) === ADMIN && l.user_id === null && l.outcome === 'CHANGED')).toBe(true);
  });

  it('switches back to a manual review without asking for any keys', async () => {
    await sandboxKeys();
    await updateVerificationSettings(ADMIN, { kyc_vendor: 'SANDBOX' });
    await EnvEntryModel.deleteMany({});
    await expect(updateVerificationSettings(ADMIN, { kyc_vendor: 'NONE' })).resolves.toMatchObject({ kyc_vendor: 'NONE' });
  });

  it.each([[0], [11], [2.5]])('refuses a cap of %p without saving anything', async (value) => {
    expect(await refusal(updateVerificationSettings(ADMIN, { bank_verification_daily_attempts: value }))).toMatchObject({
      code: 'BAD_USER_INPUT',
      field: 'bank_verification_daily_attempts',
      message: 'Enter a whole number from 1 to 10.',
    });
    expect(await refusal(updateVerificationSettings(ADMIN, { kyc_vendor_daily_attempts: value }))).toMatchObject({ field: 'kyc_vendor_daily_attempts' });
    expect(await VerificationLogModel.countDocuments()).toBe(0);
  });

  it('accepts the bounds 1 and 10, and an empty input changes nothing', async () => {
    await expect(updateVerificationSettings(ADMIN, { kyc_vendor_daily_attempts: 1, bank_verification_daily_attempts: 10 })).resolves.toMatchObject({
      kyc_vendor_daily_attempts: 1,
      bank_verification_daily_attempts: 10,
    });
    await updateVerificationSettings(ADMIN, {});
    expect(await VerificationLogModel.countDocuments({ action: 'SETTINGS' })).toBe(2);
  });
});

describe('PAN with no vendor', () => {
  it('still needs the card and goes to an admin', async () => {
    const userId = await seedUser();
    expect(await refusal(verificationService.submitPan(userId, 'ABCDE1234F', null))).toMatchObject({ code: 'BAD_USER_INPUT' });
    const row = await verificationService.submitPan(userId, 'abcde1234f', CARD);
    expect(row).toMatchObject({ status: 'PENDING', document_url: CARD, vendor_check: null });
    expect(sandbox.verifyPan).not.toHaveBeenCalled();
    await expect(verificationService.options(userId)).resolves.toEqual({ pan_auto_check: false, aadhaar_otp: false, vendor_checks_left: null });
  });
});

describe('PAN with a vendor', () => {
  beforeEach(async () => {
    await sandboxKeys();
    await useVendor('SANDBOX');
  });

  it('approves at once when the record name matches the profile — no card needed', async () => {
    const userId = await seedUser({ first_name: 'Asha', last_name: 'Rao', dob: new Date('1994-03-09') });
    sandbox.verifyPan.mockResolvedValue({ outcome: 'VALID', registered_name: 'ASHA RAO', name_matched: null });

    const row = await verificationService.submitPan(userId, 'ABCDE1234F');
    expect(row).toMatchObject({ status: 'APPROVED', pan_number: '••••••234F', vendor_check: { vendor: 'SANDBOX', state: 'MATCHED', registered_name: 'ASHA RAO', test_mode: false } });
    expect(sandbox.verifyPan.mock.calls[0][1]).toEqual({ pan: 'ABCDE1234F', name: 'Asha Rao', dob: new Date('1994-03-09') });
    expect(sandbox.verifyPan.mock.calls[0][0]).toMatchObject({ api_key: 'key_test_1', test_mode: 'true' });
    const [line] = await logsOf(userId);
    expect(line).toMatchObject({ action: 'PAN_CHECK', outcome: 'MATCHED', vendor: 'SANDBOX', detail_last4: '234F', test_mode: true });
    await expect(verificationService.options(userId)).resolves.toEqual({ pan_auto_check: true, aadhaar_otp: true, vendor_checks_left: 2 });
  });

  it('waits for an admin when the record holds another name', async () => {
    const userId = await seedUser();
    sandbox.verifyPan.mockResolvedValue({ outcome: 'VALID', registered_name: 'RAHUL VERMA', name_matched: null });
    await expect(verificationService.submitPan(userId, 'ABCDE1234F', CARD)).resolves.toMatchObject({
      status: 'PENDING',
      document_url: CARD,
      vendor_check: { state: 'MISMATCH', registered_name: 'RAHUL VERMA' },
    });
  });

  it("trusts the vendor's own name verdict when it gives one", async () => {
    const userId = await seedUser();
    sandbox.verifyPan.mockResolvedValue({ outcome: 'VALID', registered_name: null, name_matched: false });
    await expect(verificationService.submitPan(userId, 'ABCDE1234F')).resolves.toMatchObject({ status: 'PENDING', vendor_check: { state: 'MISMATCH' } });
  });

  it('rejects a PAN the records do not hold, so the person can correct it', async () => {
    const userId = await seedUser();
    sandbox.verifyPan.mockResolvedValue({ outcome: 'INVALID', reason: 'PAN does not exist' });
    await expect(verificationService.submitPan(userId, 'ABCDE1234F')).resolves.toMatchObject({
      status: 'REJECTED',
      reject_reason: 'The Income Tax records have no valid PAN with this number.',
      vendor_check: { state: 'INVALID' },
    });
    expect(sandbox.verifyPan).toHaveBeenCalledTimes(1);
    // Rejected, so a corrected PAN may go again.
    sandbox.verifyPan.mockResolvedValue({ outcome: 'VALID', registered_name: 'Asha Rao', name_matched: null });
    await expect(verificationService.submitPan(userId, 'ABCDE1234G')).resolves.toMatchObject({ status: 'APPROVED' });
  });

  it('leaves the PAN for an admin when the vendor cannot answer, and logs why', async () => {
    const userId = await seedUser();
    sandbox.verifyPan.mockRejectedValue(new KycVendorError('Sandbox did not answer within 15s'));
    await expect(verificationService.submitPan(userId, 'ABCDE1234F')).resolves.toMatchObject({
      status: 'PENDING',
      vendor_check: { state: 'ERROR', failure_reason: 'Sandbox did not answer within 15s' },
    });
    expect(await logsOf(userId)).toEqual([expect.objectContaining({ outcome: 'ERROR', message: 'Sandbox did not answer within 15s' })]);
  });

  it('lets a programming error surface instead of hiding it as a vendor outage', async () => {
    const userId = await seedUser();
    sandbox.verifyPan.mockRejectedValue(new TypeError('boom'));
    await expect(verificationService.submitPan(userId, 'ABCDE1234F')).rejects.toThrow('boom');
  });

  it('never overwrites an admin verdict given while the vendor was answering', async () => {
    const userId = await seedUser();
    sandbox.verifyPan.mockImplementation(async () => {
      await verificationService.review(ADMIN, userId, 'PAN', 'REJECTED', 'Blurred card');
      return { outcome: 'VALID', registered_name: 'Asha Rao', name_matched: null };
    });
    await expect(verificationService.submitPan(userId, 'ABCDE1234F', CARD)).resolves.toMatchObject({ status: 'REJECTED', reject_reason: 'Blurred card' });
  });

  it('stops at the daily cap; with a card the PAN still goes to an admin', async () => {
    await useVendor('SANDBOX', 1);
    const userId = await seedUser();
    sandbox.verifyPan.mockResolvedValue({ outcome: 'INVALID', reason: 'no' });
    await verificationService.submitPan(userId, 'ABCDE1234F');
    expect(await refusal(verificationService.submitPan(userId, 'ABCDE1234G'))).toMatchObject({ code: 'VERIFICATION_ATTEMPTS_EXHAUSTED' });
    await expect(verificationService.submitPan(userId, 'ABCDE1234G', CARD)).resolves.toMatchObject({ status: 'PENDING', vendor_check: null });
    expect(sandbox.verifyPan).toHaveBeenCalledTimes(1);
  });
});

describe('Aadhaar by OTP', () => {
  beforeEach(async () => {
    await sandboxKeys();
    await useVendor('SANDBOX');
  });

  it('is refused with no vendor, or with a vendor that has no OTP flow (Cashfree)', async () => {
    const userId = await seedUser();
    await useVendor('NONE');
    expect(await refusal(verificationService.requestAadhaarOtp(userId, AADHAAR))).toMatchObject({ code: 'FAILED_PRECONDITION' });
    await useVendor('CASHFREE');
    expect(await refusal(verificationService.requestAadhaarOtp(userId, AADHAAR))).toMatchObject({ code: 'FAILED_PRECONDITION' });
    await expect(verificationService.options(userId)).resolves.toEqual({ pan_auto_check: true, aadhaar_otp: false, vendor_checks_left: 3 });
  });

  it('checks the number before anything is sent', async () => {
    const userId = await seedUser();
    expect(await refusal(verificationService.requestAadhaarOtp(userId, '123456789012'))).toMatchObject({ field: 'aadhaar_number' });
    expect(sandbox.request).not.toHaveBeenCalled();
  });

  it('sends the OTP, keeps only the last four, then approves when the UIDAI name matches', async () => {
    const userId = await seedUser();
    sandbox.request.mockResolvedValue({ outcome: 'SENT', reference_id: 'ref_1' });
    sandbox.verify.mockResolvedValue({ outcome: 'VALID', registered_name: 'Asha Rao' });

    await expect(verificationService.requestAadhaarOtp(userId, '4991 1866 5246')).resolves.toEqual({ aadhaar_last4: '5246', expires_in_seconds: 600 });
    expect(sandbox.request.mock.calls[0][1]).toBe(AADHAAR);
    const row = await verificationService.verifyAadhaarOtp(userId, ' 123456 ');
    expect(row).toMatchObject({ status: 'APPROVED', aadhaar_last4: '5246', document_url: null, vendor_check: { state: 'MATCHED', registered_name: 'Asha Rao', test_mode: true } });
    expect(sandbox.verify.mock.calls[0].slice(1)).toEqual(['ref_1', '123456']);

    const lines = await logsOf(userId);
    expect(lines.map((l) => `${l.action}:${l.outcome}`)).toEqual(['AADHAAR_OTP:SENT', 'AADHAAR_VERIFY:MATCHED']);
    expect(JSON.stringify(lines)).not.toContain(AADHAAR);
    // The OTP is spent: verifying it again finds nothing to verify.
    expect(await refusal(verificationService.verifyAadhaarOtp(userId, '123456'))).toMatchObject({ field: 'otp', message: 'This OTP has expired. Ask for a new one.' });
    // And an approved Aadhaar takes no new OTP.
    expect(await refusal(verificationService.requestAadhaarOtp(userId, AADHAAR))).toMatchObject({ code: 'VERIFICATION_ALREADY_APPROVED' });
  });

  it('sends a different UIDAI name to an admin, who then sees it under review', async () => {
    const userId = await seedUser();
    sandbox.request.mockResolvedValue({ outcome: 'SENT', reference_id: 'ref_2' });
    sandbox.verify.mockResolvedValue({ outcome: 'VALID', registered_name: 'Priya Singh' });
    await verificationService.requestAadhaarOtp(userId, AADHAAR);
    await expect(verificationService.verifyAadhaarOtp(userId, '654321')).resolves.toMatchObject({ status: 'PENDING', vendor_check: { state: 'MISMATCH' } });
    expect(await refusal(verificationService.requestAadhaarOtp(userId, AADHAAR))).toMatchObject({ code: 'VERIFICATION_UNDER_REVIEW' });
  });

  it('sends a profile with no name to an admin even when UIDAI returns one', async () => {
    const userId = await seedUser({});
    sandbox.request.mockResolvedValue({ outcome: 'SENT', reference_id: 'ref_8' });
    sandbox.verify.mockResolvedValue({ outcome: 'VALID', registered_name: 'Asha Rao' });
    await verificationService.requestAadhaarOtp(userId, AADHAAR);
    await expect(verificationService.verifyAadhaarOtp(userId, '123456')).resolves.toMatchObject({ status: 'PENDING', vendor_check: { state: 'MISMATCH' } });
  });

  it('reports an Aadhaar the vendor cannot send an OTP for, and a vendor outage', async () => {
    const userId = await seedUser();
    sandbox.request.mockResolvedValueOnce({ outcome: 'INVALID', reason: 'Invalid Aadhaar Card' });
    expect(await refusal(verificationService.requestAadhaarOtp(userId, AADHAAR))).toMatchObject({ code: 'BAD_USER_INPUT', message: 'Invalid Aadhaar Card' });
    sandbox.request.mockRejectedValueOnce(new KycVendorError('Sandbox could not be reached'));
    expect(await refusal(verificationService.requestAadhaarOtp(userId, AADHAAR))).toMatchObject({ code: 'SERVICE_UNAVAILABLE' });
    sandbox.request.mockRejectedValueOnce(new TypeError('boom'));
    await expect(verificationService.requestAadhaarOtp(userId, AADHAAR)).rejects.toThrow('boom');
    expect((await logsOf(userId)).map((l) => l.outcome)).toEqual(['INVALID', 'ERROR']);
  });

  it('refuses a malformed OTP, and an OTP when none was sent', async () => {
    const userId = await seedUser();
    expect(await refusal(verificationService.verifyAadhaarOtp(userId, '12345'))).toMatchObject({ field: 'otp', message: 'Enter the 6-digit OTP.' });
    expect(await refusal(verificationService.verifyAadhaarOtp(userId, '123456'))).toMatchObject({ message: 'This OTP has expired. Ask for a new one.' });
  });

  it(`spends the OTP after ${MAX_WRONG_OTPS} wrong tries`, async () => {
    const userId = await seedUser();
    sandbox.request.mockResolvedValue({ outcome: 'SENT', reference_id: 'ref_3' });
    sandbox.verify.mockResolvedValue({ outcome: 'WRONG_OTP', reason: 'Invalid OTP' });
    await verificationService.requestAadhaarOtp(userId, AADHAAR);
    for (let i = 1; i < MAX_WRONG_OTPS; i++) {
      expect(await refusal(verificationService.verifyAadhaarOtp(userId, '000000'))).toMatchObject({ message: 'The OTP is wrong. Check it and try again.' });
    }
    expect(await refusal(verificationService.verifyAadhaarOtp(userId, '000000'))).toMatchObject({ message: 'That OTP was wrong too many times. Ask for a new one.' });
    expect(await refusal(verificationService.verifyAadhaarOtp(userId, '000000'))).toMatchObject({ message: 'This OTP has expired. Ask for a new one.' });
    expect(sandbox.verify).toHaveBeenCalledTimes(MAX_WRONG_OTPS);
  });

  it('refuses an OTP older than ten minutes', async () => {
    const userId = await seedUser();
    sandbox.request.mockResolvedValue({ outcome: 'SENT', reference_id: 'ref_4' });
    await verificationService.requestAadhaarOtp(userId, AADHAAR);
    await VerificationLogModel.collection.updateMany({}, { $set: { created_at: new Date(Date.now() - 11 * 60 * 1000) } });
    expect(await refusal(verificationService.verifyAadhaarOtp(userId, '123456'))).toMatchObject({ message: 'This OTP has expired. Ask for a new one.' });
  });

  it('keeps the OTP when the vendor cannot check it, so the person can retry', async () => {
    const userId = await seedUser();
    sandbox.request.mockResolvedValue({ outcome: 'SENT', reference_id: 'ref_5' });
    sandbox.verify.mockRejectedValueOnce(new KycVendorError('Sandbox had an error (HTTP 502)')).mockResolvedValueOnce({ outcome: 'VALID', registered_name: 'Asha Rao' });
    await verificationService.requestAadhaarOtp(userId, AADHAAR);
    expect(await refusal(verificationService.verifyAadhaarOtp(userId, '123456'))).toMatchObject({ code: 'SERVICE_UNAVAILABLE' });
    await expect(verificationService.verifyAadhaarOtp(userId, '123456')).resolves.toMatchObject({ status: 'APPROVED' });
    sandbox.verify.mockRejectedValueOnce(new TypeError('boom'));
    sandbox.request.mockResolvedValue({ outcome: 'SENT', reference_id: 'ref_6' });
    const other = await seedUser();
    await verificationService.requestAadhaarOtp(other, AADHAAR);
    await expect(verificationService.verifyAadhaarOtp(other, '123456')).rejects.toThrow('boom');
  });

  it('counts OTPs against the same daily vendor cap as PAN checks', async () => {
    await useVendor('SANDBOX', 2);
    const userId = await seedUser();
    sandbox.request.mockResolvedValue({ outcome: 'SENT', reference_id: 'ref_7' });
    sandbox.verifyPan.mockResolvedValue({ outcome: 'INVALID', reason: 'no' });
    await verificationService.submitPan(userId, 'ABCDE1234F');
    await verificationService.requestAadhaarOtp(userId, AADHAAR);
    expect(await refusal(verificationService.requestAadhaarOtp(userId, AADHAAR))).toMatchObject({ code: 'VERIFICATION_ATTEMPTS_EXHAUSTED' });
  });
});

describe('the trail and the CRM tab', () => {
  it('logs admin verdicts and pages the trail with names, newest first, per person when asked', async () => {
    const asha = await seedUser();
    const priya = await seedUser({ first_name: 'Priya' });
    await UserModel.collection.insertOne({ _id: new Types.ObjectId(ADMIN), profile: { first_name: 'Admin', last_name: 'One' } } as never);
    await verificationService.submitPan(asha, 'ABCDE1234F', CARD);
    await verificationService.submitPan(priya, 'ABCDE1234G', CARD);
    await verificationService.review(ADMIN, asha, 'PAN', 'REJECTED', 'Blurred card');
    await verificationService.review(ADMIN, priya, 'PAN', 'APPROVED');

    const all = await verificationLogsTable({ page: 1, page_size: 10 });
    expect(all.total).toBe(2);
    expect(all.rows[0]).toMatchObject({ action: 'REVIEW', vendor: 'MANUAL', outcome: 'APPROVED', message: 'PAN approved', user_name: 'Priya', actor_name: 'Admin One' });
    const mine = await verificationLogsTable({ filters: [{ field: 'outcome', op: 'eq', value: 'REJECTED' }] }, asha);
    expect(mine.rows).toEqual([expect.objectContaining({ user_id: asha, user_name: 'Asha Rao', message: 'Blurred card', type: 'PAN' })]);
    await expect(verificationLogsTable({}, 'not-an-id')).resolves.toMatchObject({ total: 0, rows: [] });
    // A person since deleted keeps their line, without a name.
    const gone = String(new Types.ObjectId());
    await logVerification({ user_id: gone, type: 'PAN', vendor: 'SANDBOX', action: 'PAN_CHECK', outcome: 'ERROR' });
    expect((await verificationLogsTable({}, gone)).rows[0]).toMatchObject({ user_id: gone, user_name: '', actor_name: '' });
  });

  it('never lets a failed trail write undo the check, but reports it', async () => {
    const report = jest.spyOn(logs.server, 'error').mockImplementation(() => undefined);
    jest.spyOn(VerificationLogModel, 'create').mockRejectedValueOnce(new Error('disk full'));
    await expect(logVerification({ user_id: 'not-an-id', type: null, vendor: 'MANUAL', action: 'SETTINGS', outcome: 'CHANGED' })).resolves.toBeUndefined();
    expect(report).toHaveBeenCalledWith('verification', 'log-write', expect.objectContaining({ action: 'SETTINGS' }));
    report.mockRestore();
  });

  it('writes a bare line with no person, actor or message, and shows its empty fields as empty', async () => {
    await logVerification({ user_id: null, type: null, vendor: 'MANUAL', action: 'SETTINGS', outcome: 'CHANGED' });
    const [row] = (await verificationLogsTable({})).rows;
    expect(row).toMatchObject({ user_id: null, actor_id: null, user_name: '', actor_name: '', message: '', type: null, test_mode: false });
    expect(toLogPub({ _id: 'x', vendor: 'MANUAL', action: 'SETTINGS', outcome: 'CHANGED' })).toEqual({
      id: 'x', user_id: null, actor_id: null, type: null, vendor: 'MANUAL', action: 'SETTINGS', outcome: 'CHANGED',
      message: '', detail_last4: '', test_mode: false, created_at: '',
    });
  });

  it("shows a CRM lead the matched account's verifications, masked, and nothing for an unmatched lead", async () => {
    const userId = await seedUser();
    await verificationService.submitPan(userId, 'ABCDE1234F', CARD);
    const lead = await HostLeadModel.collection.insertOne({ host_name: 'Asha', contacts: [{ email: `${userId}@duncit.com` }] } as never);
    const stranger = await HostLeadModel.collection.insertOne({ host_name: 'Nobody', contacts: [{ email: 'nobody@duncit.com' }] } as never);
    const bare = await HostLeadModel.collection.insertOne({ host_name: 'Bare' } as never);

    const found = await crmLeadVerifications('HOST_LEAD', String(lead.insertedId));
    expect(found).toMatchObject({ user_id: userId, full_name: 'Asha Rao' });
    expect(found.verifications).toHaveLength(6);
    expect(found.verifications.find((v) => v.type === 'PAN')).toMatchObject({ status: 'PENDING', pan_number: '••••••234F' });
    await expect(crmLeadVerifications('HOST_LEAD', String(stranger.insertedId))).resolves.toEqual({ user_id: null, full_name: null, verifications: [] });
    await expect(crmLeadVerifications('HOST_LEAD', String(bare.insertedId))).resolves.toMatchObject({ user_id: null });
  });

  it('refuses an unknown lead type, a bad id and a missing lead', async () => {
    expect(await refusal(crmLeadVerifications('USER', ADMIN))).toMatchObject({ code: 'BAD_USER_INPUT', field: 'entity_type' });
    expect(await refusal(crmLeadVerifications('VENUE_LEAD', 'nope'))).toMatchObject({ code: 'NOT_FOUND' });
    expect(await refusal(crmLeadVerifications('VENUE_LEAD', ADMIN))).toMatchObject({ code: 'NOT_FOUND' });
  });
});
