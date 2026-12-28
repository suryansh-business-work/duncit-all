// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { copy } from '../../../lib/__tests__/apps-fixtures';
import { closeDialog, createSignIn, openDialog } from '../otp';
import { readName, readToken } from '../session';
import { OTP_DIALOG, submit, type } from './dom-fixtures';
import { Refusal, settle, stubApi } from './harness';

const URL = 'https://api.test/graphql';
const q = <T extends Element>(selector: string) => document.querySelector(selector) as T;
const phoneForm = () => q<HTMLFormElement>('[data-otp-phone]');
const codeForm = () => q<HTMLFormElement>('[data-otp-code]');
const phoneError = () => phoneForm().querySelector('[data-otp-error]')?.textContent;
const codeError = () => codeForm().querySelector('[data-otp-error]')?.textContent;
const sentOk = { requestLoginOtp: { ok: true, registered: true, sent: true, resend_after_seconds: 2 } };
const login = { loginWithOtp: { token: 'tok', user: { first_name: 'Asha' } } };

let warn: ReturnType<typeof vi.spyOn>;
beforeEach(() => {
  document.body.innerHTML = OTP_DIALOG;
  warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  localStorage.clear();
});

const start = () => {
  const dialog = q<HTMLDialogElement>('[data-otp-dialog]');
  const open = createSignIn(dialog, URL, copy.otp);
  return { dialog, result: open() };
};

async function toCodeStep(wait = 2) {
  const api = stubApi({ SiteRequestLoginOtp: { requestLoginOtp: { ...sentOk.requestLoginOtp, resend_after_seconds: wait } }, SiteLoginWithOtp: login });
  const flow = start();
  type(q('#otpPhone'), '98765 43210');
  submit(phoneForm());
  await settle();
  return { api, ...flow };
}

describe('openDialog / closeDialog', () => {
  it('uses the modal dialog where the browser has one, else the open attribute', () => {
    const dialog = document.createElement('dialog') as HTMLDialogElement & { showModal?: () => void; close?: () => void };
    openDialog(dialog);
    expect(dialog.hasAttribute('open')).toBe(true);
    closeDialog(dialog);
    expect(dialog.hasAttribute('open')).toBe(false);
    const showModal = vi.fn();
    const close = vi.fn();
    Object.assign(dialog, { showModal, close });
    openDialog(dialog);
    closeDialog(dialog);
    expect(showModal).toHaveBeenCalled();
    expect(close).toHaveBeenCalled();
  });
});

describe('createSignIn', () => {
  it('signs a member in with a code to their phone and remembers them', async () => {
    const { api, dialog, result } = await toCodeStep();
    expect(dialog.hasAttribute('open')).toBe(true);
    expect(api.sent[0].variables).toEqual({ input: { channel: 'PHONE', phone_extension: '+91', phone_number: '9876543210' } });
    expect(codeForm().hidden).toBe(false);
    expect(phoneForm().hidden).toBe(true);
    expect(q('[data-otp-sent]').textContent).toBe('Code sent to +91 9876543210');
    type(q('#otpCode'), '12a3456');
    expect(q<HTMLInputElement>('#otpCode').value).toBe('123456');
    submit(codeForm());
    expect(await result).toBe(true);
    expect(api.sent[1].variables).toEqual({ input: { channel: 'PHONE', phone_extension: '+91', phone_number: '9876543210', otp: '123456' } });
    expect(readToken()).toBe('tok');
    expect(readName()).toBe('Asha');
    expect(q('[data-otp-expiry]').textContent).toBe('');
    expect(dialog.hasAttribute('open')).toBe(false);
    expect(document.querySelector('[data-toast]')?.textContent).toBe(copy.otp.signedIn);
  });

  it('keeps a member with no first name signed in without one', async () => {
    const api = stubApi({ SiteRequestLoginOtp: sentOk, SiteLoginWithOtp: { loginWithOtp: { token: 't2', user: null } } });
    const { result } = start();
    type(q('#otpPhone'), '9876543210');
    submit(phoneForm());
    await settle();
    type(q('#otpCode'), '123456');
    submit(codeForm());
    expect(await result).toBe(true);
    expect(readName()).toBe('');
    expect(api.ops()).toHaveLength(2);
  });

  it('checks the number and the code with the shared patterns before asking', async () => {
    const api = stubApi({});
    start();
    type(q('#otpPhone'), '12345');
    submit(phoneForm());
    expect(phoneError()).toBe(copy.otp.invalidPhone);
    expect(q('#otpPhone').getAttribute('aria-invalid')).toBe('true');
    type(q('#otpPhone'), '9');
    expect(phoneError()).toBe('');
    expect(api.ops()).toEqual([]);
  });

  it('rejects a short code without asking', async () => {
    const { api } = await toCodeStep();
    type(q('#otpCode'), '123');
    submit(codeForm());
    expect(codeError()).toBe(copy.otp.invalidCode);
    expect(api.ops()).toEqual(['SiteRequestLoginOtp']);
  });

  it('points a number with no account to the Duncit app', async () => {
    stubApi({ SiteRequestLoginOtp: { requestLoginOtp: { ...sentOk.requestLoginOtp, registered: false } } });
    start();
    type(q('#otpPhone'), '9876543210');
    submit(phoneForm());
    await settle();
    expect(q<HTMLElement>('[data-otp-unregistered]').hidden).toBe(false);
    expect(codeForm().hidden).toBe(true);
  });

  it('says to wait when there were too many tries, and a plain failure otherwise', async () => {
    stubApi({ SiteRequestLoginOtp: new Refusal('slow down', 'TOO_MANY_REQUESTS') });
    start();
    type(q('#otpPhone'), '9876543210');
    submit(phoneForm());
    await settle();
    expect(phoneError()).toBe(copy.otp.rateLimited);
    stubApi({ SiteRequestLoginOtp: new Refusal('down') });
    submit(phoneForm());
    await settle();
    expect(phoneError()).toBe(copy.otp.failed);
    expect(warn).toHaveBeenCalledWith('sign-in code not sent', expect.any(Error));
    expect(q<HTMLButtonElement>('[data-otp-phone] [type="submit"]').disabled).toBe(false);
  });

  it('opens the code box when a code is already out for that number', async () => {
    stubApi({ SiteRequestLoginOtp: new Refusal('wait', 'TOO_MANY_REQUESTS', { retry_after_seconds: 45 }) });
    start();
    type(q('#otpPhone'), '9876543210');
    submit(phoneForm());
    await settle();
    expect(codeForm().hidden).toBe(false);
    expect(q('[data-otp-sent]').textContent).toBe('Code sent to +91 9876543210');
    expect(q('[data-otp-resend]').textContent).toMatch(/^Resend in 0:4\d$/);
  });

  it('says a wrong code did not work', async () => {
    await toCodeStep();
    stubApi({ SiteLoginWithOtp: new Refusal('bad code') });
    type(q('#otpCode'), '000000');
    submit(codeForm());
    await settle();
    expect(codeError()).toBe(copy.otp.wrongCode);
    type(q('#otpCode'), '1');
    expect(codeError()).toBe('');
  });

  it('counts down before a code can be sent again, then sends one', async () => {
    vi.useFakeTimers();
    const api = stubApi({ SiteRequestLoginOtp: sentOk });
    start();
    type(q('#otpPhone'), '9876543210');
    submit(phoneForm());
    await vi.advanceTimersByTimeAsync(0);
    const resend = q<HTMLButtonElement>('[data-otp-resend]');
    expect(resend.disabled).toBe(true);
    expect(resend.textContent).toBe('Resend in 0:02');
    expect(q('[data-otp-expiry]').textContent).toBe('Code expires in 5:00');
    await vi.advanceTimersByTimeAsync(1000);
    expect(resend.textContent).toBe('Resend in 0:01');
    expect(q('[data-otp-expiry]').textContent).toBe('Code expires in 4:59');
    await vi.advanceTimersByTimeAsync(1000);
    expect(resend.disabled).toBe(false);
    expect(resend.textContent).toBe(copy.otp.resend);
    resend.click();
    await vi.advanceTimersByTimeAsync(0);
    expect(api.ops()).toEqual(['SiteRequestLoginOtp', 'SiteRequestLoginOtp']);
  });

  it('says so when a code cannot be sent again', async () => {
    await toCodeStep(0);
    expect(q<HTMLButtonElement>('[data-otp-resend]').disabled).toBe(false);
    stubApi({ SiteRequestLoginOtp: new Refusal('wait', 'RATE_LIMITED', { retry_after_seconds: 60 }) });
    q<HTMLButtonElement>('[data-otp-resend]').click();
    await settle();
    expect(codeError()).toBe(copy.otp.rateLimited);
    expect(q<HTMLButtonElement>('[data-otp-resend]').disabled).toBe(true);
    expect(q('[data-otp-resend]').textContent).toMatch(/^Resend in (1:00|0:59)$/);
  });

  it('goes back to the number, and closes unsigned with the close button or Escape', async () => {
    const { result } = await toCodeStep();
    q<HTMLButtonElement>('[data-otp-change]').click();
    expect(phoneForm().hidden).toBe(false);
    q<HTMLButtonElement>('[data-otp-close]').click();
    expect(await result).toBe(false);
    const dialog = q<HTMLDialogElement>('[data-otp-dialog]');
    const cancel = new Event('cancel', { cancelable: true });
    dialog.dispatchEvent(cancel);
    expect(cancel.defaultPrevented).toBe(true);
  });

  it('starts clean each time it opens', async () => {
    stubApi({ SiteRequestLoginOtp: { requestLoginOtp: { ...sentOk.requestLoginOtp, registered: false } } });
    const dialog = q<HTMLDialogElement>('[data-otp-dialog]');
    const open = createSignIn(dialog, URL, copy.otp);
    void open();
    type(q('#otpPhone'), '9876543210');
    submit(phoneForm());
    await settle();
    const again = open();
    expect(q<HTMLInputElement>('#otpPhone').value).toBe('');
    expect(q<HTMLElement>('[data-otp-unregistered]').hidden).toBe(true);
    dialog.dispatchEvent(new Event('cancel', { cancelable: true }));
    expect(await again).toBe(false);
  });
});
