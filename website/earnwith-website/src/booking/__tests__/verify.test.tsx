// @vitest-environment jsdom
import { useState } from 'react';
import { act, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { BookingApiError, fill } from '@duncit/earn-meeting';
import { CaptchaField, type CaptchaValue } from '../verify/CaptchaField';
import { CodeEntry } from '../verify/CodeEntry';
import { EmailStep } from '../verify/EmailStep';
import { WhatsAppStep } from '../verify/WhatsAppStep';
import { CAPTCHA, captchaCopy, copy, deferred, mockApi, ok, proofTimer, refused, tooSoon, URL } from '@duncit/earn-meeting/testing';

afterEach(() => vi.unstubAllGlobals());

function CaptchaHarness({ reloadKey = 0, error = null }: Readonly<{ reloadKey?: number; error?: string | null }>) {
  const [value, setValue] = useState<CaptchaValue>({ token: '', answer: '' });
  return (
    <>
      <CaptchaField graphqlUrl={URL} copy={captchaCopy} value={value} onChange={setValue} reloadKey={reloadKey} error={error} />
      <output data-testid="captcha">{JSON.stringify(value)}</output>
    </>
  );
}
const captchaValue = () => JSON.parse(screen.getByTestId('captcha').textContent ?? '{}') as CaptchaValue;

describe('CaptchaField', () => {
  it('draws a fresh challenge, takes the answer, and fetches another on Refresh or when the parent spends it', async () => {
    let n = 0;
    const api = mockApi({ CaptchaChallenge: () => ok({ captchaChallenge: { token: `cap-${++n}`, image: `data:image/png;base64,${n}`, expires_in: 300 } }) });
    const user = userEvent.setup();
    const { rerender } = render(<CaptchaHarness />);
    expect(screen.getByText(captchaCopy.loading)).toBeInTheDocument();

    expect(await screen.findByRole('img', { name: captchaCopy.imageAlt })).toHaveAttribute('src', 'data:image/png;base64,1');
    await user.type(screen.getByLabelText(captchaCopy.label), 'K7Q');
    expect(captchaValue()).toEqual({ token: 'cap-1', answer: 'K7Q' });

    await user.click(screen.getByRole('button', { name: captchaCopy.refresh }));
    await waitFor(() => expect(captchaValue()).toEqual({ token: 'cap-2', answer: '' }));
    rerender(<CaptchaHarness reloadKey={1} error="Wrong answer" />);
    await waitFor(() => expect(captchaValue().token).toBe('cap-3'));
    expect(screen.getByRole('alert')).toHaveTextContent('Wrong answer');
    expect(screen.getByLabelText(captchaCopy.label)).toHaveAttribute('aria-invalid', 'true');
    expect(api.ops()).toEqual(['CaptchaChallenge', 'CaptchaChallenge', 'CaptchaChallenge']);
  });

  it('says the check is unavailable when no challenge can be fetched', async () => {
    mockApi({ CaptchaChallenge: () => refused('down') });
    render(<CaptchaHarness />);
    expect(await screen.findByRole('alert')).toHaveTextContent(captchaCopy.unavailable);
    expect(captchaValue().token).toBe('');
  });

  it('ignores a challenge that arrives after the field is gone', async () => {
    const slow = deferred<ReturnType<typeof ok>>();
    mockApi({ CaptchaChallenge: () => slow.promise });
    const onChange = vi.fn();
    const { unmount } = render(<CaptchaField graphqlUrl={URL} copy={captchaCopy} value={{ token: '', answer: '' }} onChange={onChange} reloadKey={0} error={null} />);
    unmount();
    await act(async () => {
      slow.resolve(CAPTCHA.CaptchaChallenge());
      await slow.promise;
    });
    expect(onChange).toHaveBeenCalledTimes(1);
    expect(onChange).toHaveBeenCalledWith({ token: '', answer: '' });
  });
});

describe('CodeEntry', () => {
  it('takes digits only, checks the shape, and shows a refusal without clearing the field', async () => {
    const onVerify = vi.fn().mockRejectedValueOnce(new BookingApiError('That code is wrong')).mockRejectedValueOnce(new Error('offline')).mockResolvedValue(undefined);
    const onResend = vi.fn();
    const user = userEvent.setup();
    render(<CodeEntry copy={copy} destination="asha@example.com" testCode="123456" timer={proofTimer()} onVerify={onVerify} onResend={onResend} />);

    expect(screen.getByText(fill(copy.codeSentTo, { destination: 'asha@example.com' }))).toBeInTheDocument();
    expect(screen.getByText(fill(copy.testCode, { code: '123456' }))).toBeInTheDocument();
    const input = screen.getByLabelText(copy.codeLabel);
    await user.type(input, '12a3');
    expect(input).toHaveValue('123');
    await user.click(screen.getByRole('button', { name: copy.verify }));
    expect(screen.getByRole('alert')).toHaveTextContent(copy.codeInvalid);
    expect(onVerify).not.toHaveBeenCalled();

    await user.type(input, '456');
    await user.click(screen.getByRole('button', { name: copy.verify }));
    expect(await screen.findByRole('alert')).toHaveTextContent('That code is wrong');
    expect(input).toHaveValue('123456');
    expect(input).toHaveAccessibleDescription('That code is wrong');
    await user.click(screen.getByRole('button', { name: copy.verify }));
    expect(await screen.findByRole('alert')).toHaveTextContent(copy.genericError);
    await user.click(screen.getByRole('button', { name: copy.verify }));
    expect(onVerify).toHaveBeenLastCalledWith('123456');
    expect(await screen.findByRole('button', { name: copy.verifying })).toBeDisabled();

    expect(screen.getByRole('button', { name: copy.resend })).toBeDisabled();
  });

  it('asks for a new code on Resend, and shows no test code when the server sent a real one', async () => {
    const onResend = vi.fn();
    render(<CodeEntry copy={copy} destination="+91 98765" testCode={null} timer={proofTimer()} onVerify={vi.fn()} onResend={onResend} />);
    await userEvent.setup().click(screen.getByRole('button', { name: copy.resend }));
    expect(onResend).toHaveBeenCalledTimes(1);
    expect(screen.queryByText(fill(copy.testCode, { code: '' }))).not.toBeInTheDocument();
  });

  it('shows how long the code works, and holds Resend with the wait on it', () => {
    const timer = proofTimer({ expiryText: 'Code expires in 4:59', waiting: true, resendText: () => 'Resend in 0:29' });
    render(<CodeEntry copy={copy} destination="+91 98765" testCode={null} timer={timer} onVerify={vi.fn()} onResend={vi.fn()} />);
    expect(screen.getByRole('timer')).toHaveTextContent('Code expires in 4:59');
    expect(screen.getByRole('button', { name: 'Resend in 0:29' })).toBeDisabled();
  });
});

describe('EmailStep', () => {
  const renderStep = () => {
    const onVerified = vi.fn();
    render(<EmailStep graphqlUrl={URL} name="Asha Rao" email="asha@example.com" copy={copy} captchaCopy={captchaCopy} onVerified={onVerified} />);
    return { onVerified, user: userEvent.setup() };
  };

  it('passes the human check, sends the code and returns the proof it verifies', async () => {
    const api = mockApi({
      ...CAPTCHA,
      RequestEarnMeetingEmailOtp: () => ok({ requestEarnMeetingEmailOtp: { expires_in_minutes: 10, resend_after_seconds: 0, sent: false, test_code: '654321' } }),
      VerifyEarnMeetingEmailOtp: () => ok({ verifyEarnMeetingEmailOtp: { token: 'email-proof', has_account: false } }),
    });
    const { onVerified, user } = renderStep();
    expect(screen.getByText(fill(copy.emailText, { email: 'asha@example.com' }))).toBeInTheDocument();
    expect(screen.getByRole('button', { name: copy.sendCode })).toBeDisabled();
    await screen.findByRole('img', { name: captchaCopy.imageAlt });

    await user.click(screen.getByRole('button', { name: copy.sendCode }));
    expect(screen.getByRole('alert')).toHaveTextContent(captchaCopy.required);
    await user.type(screen.getByLabelText(captchaCopy.label), ' K7Q ');
    await user.click(screen.getByRole('button', { name: copy.sendCode }));

    expect(await screen.findByText(fill(copy.testCode, { code: '654321' }))).toBeInTheDocument();
    expect(api.calls.find((call) => call.op === 'RequestEarnMeetingEmailOtp')?.variables).toEqual({
      input: { name: 'Asha Rao', email: 'asha@example.com', captcha_token: 'cap-1', captcha_answer: 'K7Q' },
    });
    await user.type(screen.getByLabelText(copy.codeLabel), '654321');
    await user.click(screen.getByRole('button', { name: copy.verify }));
    await waitFor(() => expect(onVerified).toHaveBeenCalledWith({ token: 'email-proof', has_account: false }));
    expect(api.calls.at(-1)?.variables).toEqual({ input: { email: 'asha@example.com', code: '654321' } });
  });

  it('explains a wrong captcha in its own words and draws a new one; other refusals show as they are', async () => {
    let reply = refused('Wrong', 'CAPTCHA_WRONG');
    const api = mockApi({ ...CAPTCHA, RequestEarnMeetingEmailOtp: () => reply });
    const { user } = renderStep();
    await screen.findByRole('img', { name: captchaCopy.imageAlt });
    await user.type(screen.getByLabelText(captchaCopy.label), 'abc');
    await user.click(screen.getByRole('button', { name: copy.sendCode }));

    expect(await screen.findByText(captchaCopy.wrong)).toBeInTheDocument();
    await waitFor(() => expect(api.ops().filter((op) => op === 'CaptchaChallenge')).toHaveLength(2));

    reply = refused('Too many codes today', 'RATE_LIMITED');
    await screen.findByRole('img', { name: captchaCopy.imageAlt });
    await user.type(screen.getByLabelText(captchaCopy.label), 'abc');
    await user.click(screen.getByRole('button', { name: copy.sendCode }));
    expect(await screen.findByText('Too many codes today')).toBeInTheDocument();
    expect(screen.queryByText(captchaCopy.wrong)).not.toBeInTheDocument();
  });

  it('goes back to the human check for a new code on Resend', async () => {
    mockApi({ ...CAPTCHA, RequestEarnMeetingEmailOtp: () => ok({ requestEarnMeetingEmailOtp: { expires_in_minutes: 10, resend_after_seconds: 0, sent: true, test_code: null } }) });
    const { user } = renderStep();
    await screen.findByRole('img', { name: captchaCopy.imageAlt });
    await user.type(screen.getByLabelText(captchaCopy.label), 'abc');
    await user.click(screen.getByRole('button', { name: copy.sendCode }));
    await user.click(await screen.findByRole('button', { name: copy.resend }));
    expect(await screen.findByRole('button', { name: copy.sendCode })).toBeInTheDocument();
  });

  it('opens the code box on "too soon", for the code already in that inbox', async () => {
    mockApi({ ...CAPTCHA, RequestEarnMeetingEmailOtp: () => tooSoon(45) });
    const { user } = renderStep();
    await screen.findByRole('img', { name: captchaCopy.imageAlt });
    await user.type(screen.getByLabelText(captchaCopy.label), 'abc');
    await user.click(screen.getByRole('button', { name: copy.sendCode }));
    expect(await screen.findByLabelText(copy.codeLabel)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /^Resend in 0:4\d$/ })).toBeDisabled();
    expect(screen.queryByText('Please wait')).not.toBeInTheDocument();
  });
});

describe('WhatsAppStep', () => {
  it('sends the signup code as soon as it opens and returns the WhatsApp proof', async () => {
    const api = mockApi({
      EarnRoleWhatsAppOtp: () => ok({ requestSignupWhatsAppOtp: { ok: true, dev_otp: '111222', resend_after_seconds: 0 } }),
      EarnRoleWhatsAppVerify: () => ok({ verifySignupWhatsAppOtp: { whatsapp_token: 'wa-proof' } }),
    });
    const onVerified = vi.fn();
    const user = userEvent.setup();
    render(<WhatsAppStep graphqlUrl={URL} phoneExtension="+91" phoneNumber="9876543210" email="asha@example.com" copy={copy} onVerified={onVerified} />);
    expect(screen.getByRole('status')).toHaveTextContent(copy.sending);

    expect(await screen.findByText(fill(copy.codeSentTo, { destination: '+91 9876543210' }))).toBeInTheDocument();
    expect(api.calls[0].variables).toEqual({ phone_extension: '+91', phone_number: '9876543210', email: 'asha@example.com' });
    await user.type(screen.getByLabelText(copy.codeLabel), '111222');
    await user.click(screen.getByRole('button', { name: copy.verify }));
    await waitFor(() => expect(onVerified).toHaveBeenCalledWith('wa-proof'));
    expect(api.calls[1].variables).toEqual({ phone_extension: '+91', phone_number: '9876543210', otp: '111222' });
  });

  it('shows why the code could not go out, retries, and resends on request', async () => {
    let down = true;
    const api = mockApi({ EarnRoleWhatsAppOtp: () => (down ? refused('This number already has an account') : ok({ requestSignupWhatsAppOtp: { ok: true, dev_otp: null, resend_after_seconds: 0 } })) });
    const user = userEvent.setup();
    render(<WhatsAppStep graphqlUrl={URL} phoneExtension="+91" phoneNumber="9876543210" email="asha@example.com" copy={copy} onVerified={vi.fn()} />);

    expect(await screen.findByRole('alert')).toHaveTextContent('This number already has an account');
    down = false;
    await user.click(screen.getByRole('button', { name: copy.retry }));
    await user.click(await screen.findByRole('button', { name: copy.resend }));
    await screen.findByRole('button', { name: copy.resend });
    expect(api.ops()).toEqual(['EarnRoleWhatsAppOtp', 'EarnRoleWhatsAppOtp', 'EarnRoleWhatsAppOtp']);
  });
});
