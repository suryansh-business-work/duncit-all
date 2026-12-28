// @vitest-environment jsdom
import { act, renderHook, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { useWhatsAppProof } from '../src/react/useWhatsAppProof';
import { copy, mockApi, ok, refused, tooSoon, URL } from './fixtures';

afterEach(() => vi.unstubAllGlobals());

function proof() {
  const onVerified = vi.fn();
  return { onVerified, hook: renderHook(() => useWhatsAppProof(URL, '+91', '9876543210', 'asha@example.com', copy, onVerified)) };
}

describe('useWhatsAppProof', () => {
  it('sends the code as soon as it opens and names where it went', async () => {
    const api = mockApi({ EarnRoleWhatsAppOtp: () => ok({ requestSignupWhatsAppOtp: { dev_otp: '4321' } }) });
    const { result } = proof().hook;
    expect(result.current).toMatchObject({ sending: true, error: null, destination: '+91 9876543210' });
    await waitFor(() => expect(result.current.sending).toBe(false));
    expect(result.current).toMatchObject({ error: null, testCode: '4321' });
    expect(api.calls).toEqual([{ op: 'EarnRoleWhatsAppOtp', variables: { phone_extension: '+91', phone_number: '9876543210', email: 'asha@example.com' } }]);
  });

  it("shows the server's refusal and sends again on retry", async () => {
    let taken = true;
    const api = mockApi({ EarnRoleWhatsAppOtp: () => (taken ? refused('This number is already registered') : ok({ requestSignupWhatsAppOtp: { dev_otp: null } })) });
    const { result } = proof().hook;
    await waitFor(() => expect(result.current.error).toBe('This number is already registered'));
    taken = false;
    act(() => result.current.send());
    expect(result.current.sending).toBe(true);
    await waitFor(() => expect(result.current.sending).toBe(false));
    expect(result.current).toMatchObject({ error: null, testCode: null });
    expect(api.ops()).toEqual(['EarnRoleWhatsAppOtp', 'EarnRoleWhatsAppOtp']);
  });

  it('counts the code down, and holds the next one for the wait the server names', async () => {
    mockApi({ EarnRoleWhatsAppOtp: () => ok({ requestSignupWhatsAppOtp: { dev_otp: null, expires_in_seconds: 300, resend_after_seconds: 60 } }) });
    const { result } = proof().hook;
    expect(result.current.timer).toMatchObject({ expiryText: '', waiting: false });
    expect(result.current.timer.resendText('Resend')).toBe('Resend');
    await waitFor(() => expect(result.current.sending).toBe(false));
    expect(result.current.timer.expiryText).toMatch(/^Code expires in (5:00|4:5\d)$/);
    expect(result.current.timer.waiting).toBe(true);
    expect(result.current.timer.resendText('Resend')).toMatch(/^Resend in (1:00|0:5\d)$/);
  });

  it('opens the code box on "too soon", for the code already on that phone', async () => {
    mockApi({ EarnRoleWhatsAppOtp: () => tooSoon(45) });
    const { result } = proof().hook;
    await waitFor(() => expect(result.current.sending).toBe(false));
    expect(result.current).toMatchObject({ error: null, testCode: null });
    expect(result.current.timer.waiting).toBe(true);
  });

  it('hands on the token for a right code, and rejects a wrong one without handing anything on', async () => {
    mockApi({
      EarnRoleWhatsAppOtp: () => ok({ requestSignupWhatsAppOtp: { dev_otp: null } }),
      EarnRoleWhatsAppVerify: (v) => (v.otp === '4321' ? ok({ verifySignupWhatsAppOtp: { whatsapp_token: 'wa-proof' } }) : refused('That code is not right')),
    });
    const { onVerified, hook } = proof();
    await waitFor(() => expect(hook.result.current.sending).toBe(false));
    await expect(hook.result.current.verify('0000')).rejects.toThrow('That code is not right');
    expect(onVerified).not.toHaveBeenCalled();
    await act(() => hook.result.current.verify('4321'));
    expect(onVerified).toHaveBeenCalledWith('wa-proof');
  });
});
