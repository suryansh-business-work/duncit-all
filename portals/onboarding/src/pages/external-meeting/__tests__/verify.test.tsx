import { render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { BookingApiError, fill } from '@duncit/earn-meeting';
import { CAPTCHA, captchaCopy, copy, deferred, mockApi, ok, proofTimer, refused, tooSoon, URL } from '@duncit/earn-meeting/testing';
import { CodeEntry } from '../verify/CodeEntry';
import { EmailStep } from '../verify/EmailStep';
import { WhatsAppStep } from '../verify/WhatsAppStep';
import { click, type } from './booking-harness';

afterEach(() => vi.unstubAllGlobals());

describe('CodeEntry', () => {
  it('takes digits only, checks the shape, and shows a refusal without clearing the field', async () => {
    const onVerify = vi.fn().mockRejectedValueOnce(new BookingApiError('That code is wrong')).mockRejectedValueOnce(new Error('offline'));
    render(<CodeEntry copy={copy} destination="asha@example.com" testCode="123456" timer={proofTimer()} onVerify={onVerify} onResend={vi.fn()} />);

    expect(screen.getByRole('status')).toHaveTextContent(fill(copy.codeSentTo, { destination: 'asha@example.com' }));
    expect(screen.getByText(fill(copy.testCode, { code: '123456' }))).toBeInTheDocument();
    const input = screen.getByLabelText(copy.codeLabel);
    type(input, '12a3');
    expect(input).toHaveValue('123');
    click(copy.verify);
    expect(await screen.findByText(copy.codeInvalid)).toBeInTheDocument();
    expect(onVerify).not.toHaveBeenCalled();

    type(input, '123456');
    click(copy.verify);
    expect(await screen.findByText('That code is wrong')).toBeInTheDocument();
    expect(input).toHaveValue('123456');
    expect(input).toHaveAccessibleDescription('That code is wrong');
    click(copy.verify);
    expect(await screen.findByText(copy.genericError)).toBeInTheDocument();
    expect(onVerify).toHaveBeenLastCalledWith('123456');
  });

  it('holds both buttons while a code is being checked', async () => {
    const pending = deferred<void>();
    render(<CodeEntry copy={copy} destination="+91 98765" testCode={null} timer={proofTimer()} onVerify={() => pending.promise} onResend={vi.fn()} />);
    type(screen.getByLabelText(copy.codeLabel), '654321');
    click(copy.verify);
    expect(await screen.findByRole('button', { name: copy.verifying })).toBeDisabled();
    expect(screen.getByRole('button', { name: copy.resend })).toBeDisabled();
    pending.resolve();
  });

  it('asks for a new code on Resend, and shows no test code when the server sent a real one', () => {
    const onResend = vi.fn();
    render(<CodeEntry copy={copy} destination="+91 98765" testCode={null} timer={proofTimer()} onVerify={vi.fn()} onResend={onResend} />);
    click(copy.resend);
    expect(onResend).toHaveBeenCalledTimes(1);
    expect(screen.queryByText(/123456/)).not.toBeInTheDocument();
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
    return onVerified;
  };

  it('passes the human check, sends the code and returns the proof it verifies', async () => {
    const api = mockApi({
      ...CAPTCHA,
      RequestEarnMeetingEmailOtp: () => ok({ requestEarnMeetingEmailOtp: { expires_in_minutes: 10, resend_after_seconds: 0, sent: false, test_code: '654321' } }),
      VerifyEarnMeetingEmailOtp: () => ok({ verifyEarnMeetingEmailOtp: { token: 'email-proof', has_account: false } }),
    });
    const onVerified = renderStep();
    expect(screen.getByText(fill(copy.emailText, { email: 'asha@example.com' }))).toBeInTheDocument();
    expect(screen.getByRole('button', { name: copy.sendCode })).toBeDisabled();
    await screen.findByRole('img', { name: captchaCopy.imageAlt });

    click(copy.sendCode);
    expect(await screen.findByText(captchaCopy.required)).toBeInTheDocument();
    type(screen.getByLabelText(captchaCopy.label), ' K7Q ');
    click(copy.sendCode);

    expect(await screen.findByText(fill(copy.testCode, { code: '654321' }))).toBeInTheDocument();
    expect(api.calls.find((call) => call.op === 'RequestEarnMeetingEmailOtp')?.variables).toEqual({
      input: { name: 'Asha Rao', email: 'asha@example.com', captcha_token: 'cap-1', captcha_answer: 'K7Q' },
    });
    type(screen.getByLabelText(copy.codeLabel), '654321');
    click(copy.verify);
    await waitFor(() => expect(onVerified).toHaveBeenCalledWith({ token: 'email-proof', has_account: false }));
    expect(api.calls.at(-1)?.variables).toEqual({ input: { email: 'asha@example.com', code: '654321' } });

    // Resend goes back to a fresh human check.
    click(copy.resend);
    expect(await screen.findByRole('button', { name: copy.sendCode })).toBeInTheDocument();
  });

  it('explains a wrong captcha in its own words and draws a new one; other refusals show as they are', async () => {
    let reply = refused('Wrong', 'CAPTCHA_WRONG');
    const api = mockApi({ ...CAPTCHA, RequestEarnMeetingEmailOtp: () => reply });
    renderStep();
    await screen.findByRole('img', { name: captchaCopy.imageAlt });
    type(screen.getByLabelText(captchaCopy.label), 'abc');
    click(copy.sendCode);

    expect(await screen.findByText(captchaCopy.wrong)).toBeInTheDocument();
    await waitFor(() => expect(api.ops().filter((op) => op === 'CaptchaChallenge')).toHaveLength(2));
    expect(screen.getByLabelText(captchaCopy.label)).toHaveValue('');

    reply = refused('Too many codes today');
    await screen.findByRole('img', { name: captchaCopy.imageAlt });
    type(screen.getByLabelText(captchaCopy.label), 'xyz');
    click(copy.sendCode);
    expect(await screen.findByText('Too many codes today')).toBeInTheDocument();
  });

  it('says it is sending while the code is on its way', async () => {
    const pending = deferred<ReturnType<typeof ok>>();
    mockApi({ ...CAPTCHA, RequestEarnMeetingEmailOtp: () => pending.promise });
    renderStep();
    await screen.findByRole('img', { name: captchaCopy.imageAlt });
    type(screen.getByLabelText(captchaCopy.label), 'abc');
    click(copy.sendCode);
    expect(await screen.findByRole('button', { name: copy.sending })).toBeDisabled();
    pending.resolve(refused('Stopped'));
    expect(await screen.findByText('Stopped')).toBeInTheDocument();
  });

  it('opens the code box on "too soon", for the code already in that inbox', async () => {
    mockApi({ ...CAPTCHA, RequestEarnMeetingEmailOtp: () => tooSoon(45) });
    renderStep();
    await screen.findByRole('img', { name: captchaCopy.imageAlt });
    type(screen.getByLabelText(captchaCopy.label), 'abc');
    click(copy.sendCode);
    expect(await screen.findByLabelText(copy.codeLabel)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /^Resend in 0:4\d$/ })).toBeDisabled();
    expect(screen.queryByText('Please wait')).not.toBeInTheDocument();
  });
});

describe('WhatsAppStep', () => {
  it('sends the code as it opens, shows a refusal with Retry, then verifies the code', async () => {
    let down = true;
    const api = mockApi({
      EarnRoleWhatsAppOtp: () => (down ? refused('This number is already registered') : ok({ requestSignupWhatsAppOtp: { ok: true, dev_otp: '111222', resend_after_seconds: 0 } })),
      EarnRoleWhatsAppVerify: () => ok({ verifySignupWhatsAppOtp: { whatsapp_token: 'wa-proof' } }),
    });
    const onVerified = vi.fn();
    render(<WhatsAppStep graphqlUrl={URL} phoneExtension="+91" phoneNumber="9876543210" email="asha@example.com" copy={copy} onVerified={onVerified} />);
    expect(screen.getByRole('status')).toHaveTextContent(copy.sending);

    expect(await screen.findByRole('alert')).toHaveTextContent('This number is already registered');
    down = false;
    click(copy.retry);
    expect(await screen.findByText(fill(copy.testCode, { code: '111222' }))).toBeInTheDocument();
    expect(screen.getByText(fill(copy.codeSentTo, { destination: '+91 9876543210' }))).toBeInTheDocument();

    type(screen.getByLabelText(copy.codeLabel), '111222');
    click(copy.verify);
    await waitFor(() => expect(onVerified).toHaveBeenCalledWith('wa-proof'));
    expect(api.calls.at(-1)?.variables).toEqual({ phone_extension: '+91', phone_number: '9876543210', otp: '111222' });
    expect(api.calls[0].variables).toEqual({ phone_extension: '+91', phone_number: '9876543210', email: 'asha@example.com' });
  });
});
