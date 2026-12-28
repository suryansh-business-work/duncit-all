/**
 * Signing in to a console with an emailed code: who is sent one, that the answer
 * never tells an address that may sign in from one that may not, what the code
 * opens, and that a code mailed just before codes moved to `otpService` still works.
 */
jest.mock('@services/email/email.service', () => {
  const actual = jest.requireActual('@services/email/email.service');
  return Object.fromEntries(
    Object.entries(actual).map(([key, value]) => [
      key,
      typeof value === 'function' ? jest.fn().mockResolvedValue({}) : value,
    ])
  );
});

import { OTP_MAX_ATTEMPTS } from '@modules/platform/otp/otp.constants';
import { OtpChallengeModel } from '@modules/platform/otp/otp.model';
import { otpService } from '@modules/platform/otp/otp.service';
import { sendPortalLoginOtpEmail } from '@services/email/email.service';
import { lockAccount, unlockAccount } from '@modules/access/accountDeletion/accountDeletion.lock';
import { sendAccountCode } from '../../account-code';
import { hashOtp } from '../../email-otp';
import { UserRoleModel } from '../../relations';
import { UserModel } from '../../user.model';
import { userService } from '../../user.service';

const send = sendPortalLoginOtpEmail as jest.Mock;
const mailed = () => send.mock.calls.at(-1)?.[0] as { to: string; name: string; otp: string; portal: string; expiresMinutes: string };
const other = (code: string) => (code === '000000' ? '111111' : '000000');
let seq = 0;

async function staff(roles: string[], over: Record<string, unknown> = {}) {
  seq += 1;
  const email = `desk${seq}@duncit.com`;
  const doc = await UserModel.create({
    profile: { first_name: 'Asha', last_name: 'K' },
    auth: { email },
    metadata: { status: 'ACTIVE' },
    ...over,
  });
  for (const role of roles) {
    await UserRoleModel.create({ user_id: doc._id, role, scope: { city: null, zone: null } });
  }
  return { id: String(doc._id), email };
}

const ask = (email: string, portal_key = 'tech') => userService.requestPortalLoginOtp({ email, portal_key });
const signIn = (email: string, otp: string, portal_key = 'tech') =>
  userService.loginWithPortalOtp({ email, otp, portal_key });

beforeEach(() => {
  jest.clearAllMocks();
  send.mockResolvedValue({});
});
afterEach(() => jest.restoreAllMocks());

describe('asking for a console sign-in code', () => {
  it('mails somebody with a role for the console, and says how long the code and the wait are', async () => {
    const { email } = await staff(['TECH_MANAGER']);

    const res = await ask(` ${email.toUpperCase()} `);

    expect(mailed()).toMatchObject({ to: email, name: 'Asha', portal: 'tech', expiresMinutes: '5' });
    expect(res).toMatchObject({ ok: true, dev_otp: mailed().otp, resend_after_seconds: 30 });
    const left = new Date(String(res.expires_at)).getTime() - Date.now();
    expect(left).toBeGreaterThan(290_000);
    expect(left).toBeLessThanOrEqual(300_000);
  });

  it.each([
    ['nobody has', async () => 'nobody@duncit.com'],
    ['has no role for the console', async () => (await staff(['USER'])).email],
    ['belongs to a blocked account', async () => (await staff(['TECH_MANAGER'], { metadata: { status: 'SUSPENDED' } })).email],
  ])('answers an address that %s the same way, and mails nothing', async (_why, address) => {
    const email = await address();

    const first = await ask(email);
    const second = await ask(email);

    expect(send).not.toHaveBeenCalled();
    expect(first).toEqual({ ok: true, dev_otp: null, expires_at: expect.any(String), resend_after_seconds: 30 });
    // And asking again too soon is the same answer everywhere too.
    expect(second).toEqual({ ok: true, dev_otp: null, expires_at: null, resend_after_seconds: expect.any(Number) });
    await expect(signIn(email, '123456')).rejects.toThrow('Invalid or expired code');
  });

  it('sends nothing to an account that is being erased', async () => {
    const { id, email } = await staff(['TECH_MANAGER']);
    lockAccount(id);
    try {
      await ask(email);
      expect(send).not.toHaveBeenCalled();
    } finally {
      unlockAccount(id);
    }
  });

  it('does not send a second code inside the wait, and the first one still works', async () => {
    const { email } = await staff(['TECH_MANAGER']);
    await ask(email);
    const again = await ask(email);

    expect(send).toHaveBeenCalledTimes(1);
    expect(again.resend_after_seconds).toBeGreaterThan(0);
    expect(again.resend_after_seconds).toBeLessThanOrEqual(30);
    await expect(signIn(email, mailed().otp)).resolves.toMatchObject({ user: { email } });
  });

  it('still answers when the mail could not go out, and passes on any other failure', async () => {
    const { email } = await staff(['TECH_MANAGER']);
    send.mockResolvedValue({ skipped: true, reason: 'template is off' });
    await expect(ask(email)).resolves.toMatchObject({ ok: true, resend_after_seconds: 30 });

    jest.spyOn(otpService, 'request').mockRejectedValueOnce(new Error('store is down'));
    await expect(ask(email)).rejects.toThrow('store is down');
  });

  it('reads an absent address and console as blank ones', async () => {
    await expect(userService.requestPortalLoginOtp({ email: undefined as never })).rejects.toThrow('Enter a valid email address');
    await expect(userService.loginWithPortalOtp({ email: undefined as never, otp: undefined as never })).rejects.toThrow('Invalid or expired code');
  });
});

describe('typing a console sign-in code', () => {
  it('opens a session once, and the code is spent', async () => {
    const { id, email } = await staff(['TECH_MANAGER']);
    await ask(email);
    const { otp } = mailed();

    const session = await signIn(email, otp);

    expect(session.token).toBeTruthy();
    expect(session.user.roles).toContain('TECH_MANAGER');
    expect((await UserModel.findById(id).lean<any>()).auth.last_login_provider).toBe('EMAIL');
    await expect(signIn(email, otp)).rejects.toThrow('Invalid or expired code');
  });

  it('opens only the console it was mailed for', async () => {
    const { email } = await staff(['SUPER_ADMIN']);
    await ask(email, 'finance');
    const { otp } = mailed();

    await expect(signIn(email, otp, 'hr')).rejects.toThrow('Invalid or expired code');
    await expect(signIn(email, otp, 'finance')).resolves.toMatchObject({ user: { email } });
  });

  it('says the same thing for a wrong code as for no code, and stops after the last guess', async () => {
    const { email } = await staff(['TECH_MANAGER']);
    await ask(email);
    const { otp } = mailed();

    for (let guess = 0; guess < OTP_MAX_ATTEMPTS; guess += 1) {
      await expect(signIn(email, other(otp))).rejects.toThrow('Invalid or expired code');
    }
    await expect(signIn(email, otp)).rejects.toThrow('Invalid or expired code');
  });

  it('refuses an account sealed, switched off or stripped of its role after the code went out', async () => {
    const sealed = await staff(['TECH_MANAGER']);
    await ask(sealed.email);
    lockAccount(sealed.id);
    try {
      await expect(signIn(sealed.email, mailed().otp)).rejects.toThrow('Invalid or expired code');
    } finally {
      unlockAccount(sealed.id);
    }

    const off = await staff(['TECH_MANAGER']);
    await ask(off.email);
    await UserModel.updateOne({ _id: off.id }, { $set: { 'metadata.status': 'SUSPENDED' } });
    await expect(signIn(off.email, mailed().otp)).rejects.toThrow('Account is not active');

    const demoted = await staff(['TECH_MANAGER']);
    await ask(demoted.email);
    await UserRoleModel.deleteMany({ user_id: demoted.id });
    await expect(signIn(demoted.email, mailed().otp)).rejects.toThrow('You do not have access to this portal');
  });
});

describe('a code mailed before codes moved', () => {
  const legacy = (id: string, over: Record<string, unknown> = {}) =>
    UserModel.updateOne(
      { _id: id },
      {
        $set: {
          'auth.portal_login_otp_hash': hashOtp('271828'),
          'auth.portal_login_otp_expires_at': new Date(Date.now() + 60_000),
          'auth.portal_login_otp_portal': 'tech',
          ...over,
        },
      }
    );

  it('still signs its owner in, once', async () => {
    const { id, email } = await staff(['TECH_MANAGER']);
    await legacy(id);
    await expect(signIn(email, '271828')).resolves.toMatchObject({ user: { email } });
    await expect(signIn(email, '271828')).rejects.toThrow('Invalid or expired code');
  });

  it('is refused when it has expired or was for another console', async () => {
    const { id, email } = await staff(['TECH_MANAGER']);
    await legacy(id, { 'auth.portal_login_otp_expires_at': new Date(Date.now() - 1) });
    await expect(signIn(email, '271828')).rejects.toThrow('Invalid or expired code');
    await legacy(id, { 'auth.portal_login_otp_portal': 'finance' });
    await expect(signIn(email, '271828')).rejects.toThrow('Invalid or expired code');
  });
});

describe('a code that could not be mailed', () => {
  const env = process.env.NODE_ENV;
  afterEach(() => {
    process.env.NODE_ENV = env;
  });

  it('is reported in production instead of leaving a screen waiting for it', async () => {
    const { id, email } = await staff([]);
    send.mockResolvedValue({ skipped: true, reason: 'template is off' });
    process.env.NODE_ENV = 'production';

    await expect(
      sendAccountCode({ purpose: 'PORTAL_LOGIN', user_id: id, email, scope: 'any' })
    ).rejects.toMatchObject({ extensions: { code: 'OTP_DELIVERY_FAILED' } });
    expect(await OtpChallengeModel.countDocuments({ scope: 'any' })).toBe(1);
  });
});
