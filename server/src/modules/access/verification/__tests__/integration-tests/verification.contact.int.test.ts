import { GraphQLError } from 'graphql';
import { Types } from 'mongoose';
import { UserModel } from '@modules/access/user/user.model';
import { otpService } from '@modules/platform/otp/otp.service';
import { verificationService } from '../../verification.service';
import { VerificationLogModel } from '../../verificationLog.model';
import { confirmNumberOtp, contactRow, numberOnFile, requestNumberOtp } from '../../verification.contact';

/**
 * PHONE and WHATSAPP on the Verification page: a code to the number already on
 * the account proves it. No SMS or WhatsApp provider is configured here, so the
 * shared otpService echoes the code back (test_code) — the same path a fresh
 * staging install takes — and every step after the send runs for real.
 */

const EXT = '+91';
const PHONE = '9812345678';
const WHATSAPP = '9898989898';

let seq = 0;
async function account(over: Record<string, unknown> = {}) {
  seq += 1;
  const user = await UserModel.create({
    auth: { email: `verify${seq}@duncit.com`, phone: { extension: EXT, number: `98000000${String(seq).padStart(2, '0')}` } },
    profile: { first_name: 'Riya' },
    ...over,
  });
  return String(user._id);
}

const withPhone = (number = PHONE, is_verified = false) => ({ auth: { email: `p${PHONE}${seq}@duncit.com`, phone: { extension: EXT, number, is_verified } } });
const withWhatsapp = (number = WHATSAPP, verified_at: Date | null = null) => ({ communication: { whatsapp: { extension: EXT, number, verified_at } } });

const refusal = async (promise: Promise<unknown>) => {
  try {
    await promise;
  } catch (error) {
    return { code: (error as GraphQLError).extensions?.code, message: (error as Error).message };
  }
  throw new Error('expected a refusal');
};

const trail = (userId: string) =>
  VerificationLogModel.find({ user_id: new Types.ObjectId(userId) }).sort({ created_at: 1, _id: 1 }).lean();

beforeAll(() => VerificationLogModel.createIndexes());
afterEach(() => jest.restoreAllMocks());

describe('the PHONE and WHATSAPP rows', () => {
  it('reads unverified until a code proves the number, masked for the person and whole for staff', async () => {
    const userId = await account({ ...withPhone(), ...withWhatsapp(WHATSAPP, new Date()) });
    const rows = await verificationService.listForUser(userId, ['PHONE', 'WHATSAPP']);
    expect(rows).toEqual([
      expect.objectContaining({ type: 'PHONE', status: 'NOT_SUBMITTED', contact_number: '+91 ••••••5678' }),
      expect.objectContaining({ type: 'WHATSAPP', status: 'VERIFIED_BY_APP', contact_number: '+91 ••••••9898' }),
    ]);
    const staff = await verificationService.listForUser(userId, ['PHONE'], { reveal: true });
    expect(staff[0].contact_number).toBe('+91 9812345678');
  });

  it('is in the admin table with the whole number as its detail, and is never reviewed by hand', async () => {
    const userId = await account(withPhone(PHONE, true));
    const page = await verificationService.tableForUser(userId, { search: 'phone' });
    expect(page.rows.map((row) => [row.type, row.status, row.details])).toEqual([['PHONE', 'VERIFIED_BY_APP', '+91 9812345678']]);
    expect(await refusal(verificationService.review('a'.repeat(24), userId, 'PHONE', 'APPROVED'))).toEqual({
      code: 'BAD_USER_INPUT',
      message: 'PHONE is verified by the app and cannot be reviewed',
    });
  });

  it('reads NOT_SUBMITTED with no number, and from an empty user', () => {
    expect(contactRow('WHATSAPP', null)).toMatchObject({ type: 'WHATSAPP', status: 'NOT_SUBMITTED', contact_number: null });
    expect(contactRow('PHONE', { auth: { phone: { is_verified: true } } })).toMatchObject({ status: 'NOT_SUBMITTED', contact_number: null });
    expect(numberOnFile({}, 'PHONE')).toEqual({ extension: '', number: '', verified: false });
  });
});

describe('proving the phone number by SMS', () => {
  it('sends a code to the number on file, verifies it, stamps the account and logs both steps', async () => {
    const userId = await account(withPhone());
    const sent = await requestNumberOtp(userId, 'PHONE');
    expect(sent.deliveries).toEqual([expect.objectContaining({ medium: 'SMS', status: 'STUBBED' })]);
    expect(sent.test_code).toMatch(/^\d{6}$/);

    const row = await confirmNumberOtp(userId, 'PHONE', String(sent.test_code));
    expect(row).toMatchObject({ type: 'PHONE', status: 'VERIFIED_BY_APP', contact_number: '+91 ••••••5678' });
    expect((await UserModel.findById(userId).lean())?.auth?.phone?.is_verified).toBe(true);
    expect((await trail(userId)).map((l) => [l.vendor, l.action, l.outcome, l.type, l.detail_last4, l.test_mode])).toEqual([
      ['MSG91', 'PHONE_OTP', 'SENT', 'PHONE', '5678', true],
      ['MSG91', 'PHONE_VERIFY', 'MATCHED', 'PHONE', '5678', false],
    ]);
    // Proved once: there is nothing more to send.
    expect(await refusal(requestNumberOtp(userId, 'PHONE'))).toEqual({ code: 'BAD_USER_INPUT', message: 'This number is already verified' });
  });

  it('logs a wrong code, leaves the number unproved, and still takes the right one', async () => {
    const userId = await account(withPhone());
    const sent = await requestNumberOtp(userId, 'PHONE');
    const wrong = String(sent.test_code) === '000000' ? '111111' : '000000';
    await expect(confirmNumberOtp(userId, 'PHONE', wrong)).rejects.toThrow();
    expect((await UserModel.findById(userId).lean())?.auth?.phone?.is_verified).toBe(false);
    expect((await trail(userId)).at(-1)).toMatchObject({ action: 'PHONE_VERIFY', outcome: 'WRONG_OTP' });

    await expect(confirmNumberOtp(userId, 'PHONE', String(sent.test_code))).resolves.toMatchObject({ status: 'VERIFIED_BY_APP' });
  });

  it('logs a failed check that threw something other than an error, with no message', async () => {
    const userId = await account(withPhone());
    jest.spyOn(otpService, 'verifyLatest').mockRejectedValueOnce('boom');
    await expect(confirmNumberOtp(userId, 'PHONE', '123456')).rejects.toBe('boom');
    expect((await trail(userId)).at(-1)).toMatchObject({ outcome: 'WRONG_OTP', message: '' });
  });

  it('refuses when the account has no number, or another account holds it', async () => {
    const noNumber = await UserModel.create({ auth: { email: `none${Date.now()}@duncit.com` }, profile: { first_name: 'Asha' } });
    expect(await refusal(requestNumberOtp(String(noNumber._id), 'PHONE'))).toEqual({
      code: 'BAD_USER_INPUT',
      message: 'Add your phone number in your profile first',
    });
    const holder = await account(withWhatsapp('9777777777'));
    const userId = await account(withPhone('9777777777'));
    expect(await refusal(requestNumberOtp(userId, 'PHONE'))).toEqual({
      code: 'CONFLICT',
      message: 'This number is linked to another account. Change it in your profile first.',
    });
    expect(holder).not.toBe(userId);
    expect(await refusal(requestNumberOtp(new Types.ObjectId().toHexString(), 'PHONE'))).toMatchObject({ code: 'NOT_FOUND' });
  });

  it('says when the provider did not carry the code, and logs it as an error', async () => {
    const userId = await account(withPhone());
    const issued = { challenge_id: 'c1', expires_at: '', resend_after_seconds: 30, test_code: null };
    jest.spyOn(otpService, 'request').mockResolvedValueOnce({ ...issued, deliveries: [{ medium: 'SMS', status: 'FAILED', reason: 'MSG91 is down' }] } as never);
    expect(await refusal(requestNumberOtp(userId, 'PHONE'))).toMatchObject({ code: 'OTP_DELIVERY_FAILED' });
    jest.spyOn(otpService, 'request').mockResolvedValueOnce({ ...issued, deliveries: [{ medium: 'SMS', status: 'FAILED', reason: '' }] } as never);
    await expect(requestNumberOtp(userId, 'PHONE')).rejects.toThrow(/could not send the code/);
    expect((await trail(userId)).map((l) => [l.outcome, l.message])).toEqual([
      ['ERROR', 'MSG91 is down'],
      ['ERROR', ''],
    ]);
  });

  it('stamps nothing when the number moved while the code was on its way', async () => {
    const userId = await account(withPhone());
    const sent = await requestNumberOtp(userId, 'PHONE');
    jest.spyOn(UserModel, 'findOneAndUpdate').mockResolvedValueOnce(null as never);
    expect(await refusal(confirmNumberOtp(userId, 'PHONE', String(sent.test_code)))).toEqual({
      code: 'CONFLICT',
      message: 'Your number changed while the code was on its way. Send a new code.',
    });
  });
});

describe('proving the WhatsApp number on WhatsApp', () => {
  it('sends on WhatsApp through AiSensy and stamps verified_at', async () => {
    const userId = await account(withWhatsapp());
    const sent = await requestNumberOtp(userId, 'WHATSAPP');
    expect(sent.deliveries).toEqual([expect.objectContaining({ medium: 'WHATSAPP', status: 'STUBBED' })]);
    await expect(confirmNumberOtp(userId, 'WHATSAPP', String(sent.test_code))).resolves.toMatchObject({ status: 'VERIFIED_BY_APP' });
    expect((await UserModel.findById(userId).lean())?.communication?.whatsapp?.verified_at).toBeInstanceOf(Date);
    expect((await trail(userId)).map((l) => [l.vendor, l.action])).toEqual([
      ['AISENSY', 'WHATSAPP_OTP'],
      ['AISENSY', 'WHATSAPP_VERIFY'],
    ]);
  });

  it('asks for a WhatsApp number first, and sends to an account with no first name', async () => {
    const userId = await account();
    expect(await refusal(requestNumberOtp(userId, 'WHATSAPP'))).toEqual({
      code: 'BAD_USER_INPUT',
      message: 'Add your WhatsApp number in your profile first',
    });
    // Written straight to the collection: the model insists on a first name that older accounts may lack.
    const nameless = new Types.ObjectId();
    await UserModel.collection.insertOne({ _id: nameless, auth: { email: `nameless${Date.now()}@duncit.com` }, ...withWhatsapp('9666666666') } as never);
    await expect(requestNumberOtp(String(nameless), 'WHATSAPP')).resolves.toMatchObject({ test_code: expect.any(String) });
  });

  it('runs through the service for the resolver', async () => {
    const userId = await account(withWhatsapp('9555555555'));
    const sent = await verificationService.requestNumberOtp(userId, 'WHATSAPP');
    await expect(verificationService.confirmNumberOtp(userId, 'WHATSAPP', String(sent.test_code))).resolves.toMatchObject({ type: 'WHATSAPP' });
  });
});
