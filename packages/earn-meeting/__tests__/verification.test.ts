import { afterEach, describe, expect, it, vi } from 'vitest';
import { BookingApiError } from '../src/api';
import { requestWhatsAppCode, verifyEmailCode, verifyWhatsAppCode } from '../src/verification';
import { mockApi, ok, refused, URL } from './fixtures';

afterEach(() => vi.unstubAllGlobals());

const PHONE = { phone_extension: '+91', phone_number: '9876543210' };

describe('verifyEmailCode', () => {
  it('sends the email and code and resolves the proof', async () => {
    const api = mockApi({ VerifyEarnMeetingEmailOtp: () => ok({ verifyEarnMeetingEmailOtp: { token: 'email-proof', has_account: true } }) });
    await expect(verifyEmailCode(URL, 'asha@example.com', '123456', 'fallback')).resolves.toEqual({ token: 'email-proof', has_account: true });
    expect(api.calls).toEqual([{ op: 'VerifyEarnMeetingEmailOtp', variables: { input: { email: 'asha@example.com', code: '123456' } } }]);
  });

  it("rejects with the server's sentence for a wrong code", async () => {
    mockApi({ VerifyEarnMeetingEmailOtp: () => refused('That code is not right') });
    await expect(verifyEmailCode(URL, 'asha@example.com', '000000', 'fallback')).rejects.toThrow('That code is not right');
  });
});

describe('requestWhatsAppCode', () => {
  it('sends the number and email and resolves the whole answer: the test-mode code and the clocks', async () => {
    const api = mockApi({ EarnRoleWhatsAppOtp: () => ok({ requestSignupWhatsAppOtp: { dev_otp: '4321', resend_after_seconds: 30 } }) });
    await expect(requestWhatsAppCode(URL, PHONE, 'asha@example.com', 'fallback')).resolves.toEqual({ dev_otp: '4321', resend_after_seconds: 30 });
    expect(api.calls[0]).toEqual({ op: 'EarnRoleWhatsAppOtp', variables: { ...PHONE, email: 'asha@example.com' } });
  });

  it('resolves no code outside test mode, and rejects a number already registered', async () => {
    let taken = false;
    mockApi({ EarnRoleWhatsAppOtp: () => (taken ? refused('This number is already registered', 'CONFLICT') : ok({ requestSignupWhatsAppOtp: { dev_otp: null } })) });
    await expect(requestWhatsAppCode(URL, PHONE, 'asha@example.com', 'fallback')).resolves.toEqual({ dev_otp: null });
    taken = true;
    await expect(requestWhatsAppCode(URL, PHONE, 'asha@example.com', 'fallback')).rejects.toBeInstanceOf(BookingApiError);
  });
});

describe('verifyWhatsAppCode', () => {
  it('sends the number and code and resolves the token', async () => {
    const api = mockApi({ EarnRoleWhatsAppVerify: () => ok({ verifySignupWhatsAppOtp: { whatsapp_token: 'wa-proof' } }) });
    await expect(verifyWhatsAppCode(URL, PHONE, '4321', 'fallback')).resolves.toBe('wa-proof');
    expect(api.calls[0]).toEqual({ op: 'EarnRoleWhatsAppVerify', variables: { ...PHONE, otp: '4321' } });
  });

  it('rejects with the fallback when the request never gets an answer', async () => {
    vi.stubGlobal('fetch', vi.fn(() => Promise.reject(new Error('offline'))));
    await expect(verifyWhatsAppCode(URL, PHONE, '4321', 'Could not reach Duncit')).rejects.toThrow('Could not reach Duncit');
  });
});
