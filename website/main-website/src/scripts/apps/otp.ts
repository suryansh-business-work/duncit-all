/**
 * Sign in to Duncit with a one-time code to the visitor's phone, in the page's
 * <dialog> (components/apps/OtpDialog.astro). The same requestLoginOtp /
 * loginWithOtp the apps use; the number and code are checked with the shared
 * @duncit/regex patterns first. A number with no Duncit account is pointed to
 * the Duncit app, which is where an account is made.
 */
import { fireAndForget, logs } from '@duncit/logs';
import { interpolate } from '@duncit/i18n';
import { OTP_6, PHONE_NUMBER_IN, toDigits } from '@duncit/regex';
import { DEFAULT_DIAL_CODE, createOtpTimer, otpCopyT, otpExpiryText, otpResendText } from '@duncit/utils';
import { askApi, isRateLimited } from './api';
import type { OtpCopy } from '../../lib/apps-copy';
import { LOGIN_OTP, REQUEST_OTP, type OtpRequest } from './queries';
import { saveSession } from './session';
import { toast } from './toast';

interface LoginResult {
  loginWithOtp: { token: string; user: { first_name: string | null } | null };
}

const pick = <T extends Element>(root: ParentNode, selector: string): T => root.querySelector<T>(selector) as T;

export function openDialog(dialog: HTMLDialogElement): void {
  if (typeof dialog.showModal === 'function') dialog.showModal();
  else dialog.setAttribute('open', '');
}

export function closeDialog(dialog: HTMLDialogElement): void {
  if (typeof dialog.close === 'function') dialog.close();
  else dialog.removeAttribute('open');
}

/** Wires the dialog once; the returned function opens it and resolves true once the visitor is signed in. */
export function createSignIn(dialog: HTMLDialogElement, url: string, copy: OtpCopy): () => Promise<boolean> {
  const phoneForm = pick<HTMLFormElement>(dialog, '[data-otp-phone]');
  const codeForm = pick<HTMLFormElement>(dialog, '[data-otp-code]');
  const phoneInput = pick<HTMLInputElement>(phoneForm, 'input');
  const codeInput = pick<HTMLInputElement>(codeForm, 'input');
  const phoneError = pick<HTMLElement>(phoneForm, '[data-otp-error]');
  const codeError = pick<HTMLElement>(codeForm, '[data-otp-error]');
  const unregistered = pick<HTMLElement>(phoneForm, '[data-otp-unregistered]');
  const sentTo = pick<HTMLElement>(codeForm, '[data-otp-sent]');
  const resend = pick<HTMLButtonElement>(codeForm, '[data-otp-resend]');
  let resolver: ((ok: boolean) => void) | null = null;
  let phone = '';
  const expiry = pick<HTMLElement>(codeForm, '[data-otp-expiry]');
  const timer = createOtpTimer();
  const timerT = otpCopyT(copy.timer);

  const say = (target: HTMLElement, input: HTMLInputElement, text: string) => {
    target.textContent = text;
    input.setAttribute('aria-invalid', String(text !== ''));
  };
  const failure = (error: unknown, fallback: string) => (isRateLimited(error) ? copy.rateLimited : fallback);
  const step = (which: 'phone' | 'code') => {
    phoneForm.hidden = which !== 'phone';
    codeForm.hidden = which !== 'code';
    (which === 'phone' ? phoneInput : codeInput).focus();
  };
  timer.subscribe(() => {
    const clock = timer.getSnapshot();
    expiry.textContent = otpExpiryText(clock, timerT);
    resend.disabled = clock.resendIn > 0;
    resend.textContent = otpResendText(clock, copy.resend, timerT);
  });
  const finish = (ok: boolean) => {
    if (ok) timer.clear();
    closeDialog(dialog);
    resolver?.(ok);
    resolver = null;
  };
  const contact = () => ({ channel: 'PHONE', phone_extension: DEFAULT_DIAL_CODE, phone_number: phone });
  const openCode = () => {
    sentTo.textContent = interpolate(copy.sentTo, { phone: `${DEFAULT_DIAL_CODE} ${phone}` });
    step('code');
  };
  const send = async (): Promise<boolean> => {
    const { requestLoginOtp } = await askApi<{ requestLoginOtp: OtpRequest }>(url, REQUEST_OTP, { input: contact() });
    unregistered.hidden = requestLoginOtp.registered;
    if (!requestLoginOtp.registered) return false;
    timer.sent(requestLoginOtp);
    return true;
  };
  const busy = (form: HTMLFormElement, work: () => Promise<void>): void => {
    const submit = pick<HTMLButtonElement>(form, '[type="submit"]');
    submit.disabled = true;
    const done = work().finally(() => {
      submit.disabled = false;
    });
    fireAndForget(done, logs.website.duncit, 'apps', 'otp');
  };

  phoneInput.addEventListener('input', () => {
    phoneInput.value = toDigits(phoneInput.value);
    say(phoneError, phoneInput, '');
  });
  codeInput.addEventListener('input', () => {
    codeInput.value = toDigits(codeInput.value);
    say(codeError, codeInput, '');
  });
  phoneForm.addEventListener('submit', (event) => {
    event.preventDefault();
    phone = toDigits(phoneInput.value);
    if (!PHONE_NUMBER_IN.test(phone)) return say(phoneError, phoneInput, copy.invalidPhone);
    busy(phoneForm, async () => {
      try {
        if (await send()) openCode();
      } catch (error) {
        console.warn('sign-in code not sent', error);
        // "Too soon" means a code is already out for this number, so its box opens.
        if (timer.refused(error)) openCode();
        else say(phoneError, phoneInput, failure(error, copy.failed));
      }
    });
  });
  codeForm.addEventListener('submit', (event) => {
    event.preventDefault();
    const otp = toDigits(codeInput.value);
    if (!OTP_6.test(otp)) return say(codeError, codeInput, copy.invalidCode);
    busy(codeForm, async () => {
      try {
        const { loginWithOtp } = await askApi<LoginResult>(url, LOGIN_OTP, { input: { ...contact(), otp } });
        saveSession(loginWithOtp.token, loginWithOtp.user?.first_name ?? '');
        toast(copy.signedIn);
        finish(true);
      } catch (error) {
        console.warn('sign-in refused', error);
        say(codeError, codeInput, failure(error, copy.wrongCode));
      }
    });
  });
  resend.addEventListener('click', () => {
    send().catch((error: unknown) => {
      console.warn('sign-in code not sent again', error);
      timer.refused(error);
      say(codeError, codeInput, failure(error, copy.failed));
    });
  });
  pick<HTMLButtonElement>(codeForm, '[data-otp-change]').addEventListener('click', () => step('phone'));
  pick<HTMLButtonElement>(dialog, '[data-otp-close]').addEventListener('click', () => finish(false));
  dialog.addEventListener('cancel', (event) => {
    event.preventDefault();
    finish(false);
  });

  return () =>
    new Promise<boolean>((resolve) => {
      resolver = resolve;
      phoneForm.reset();
      codeForm.reset();
      say(phoneError, phoneInput, '');
      say(codeError, codeInput, '');
      unregistered.hidden = true;
      openDialog(dialog);
      step('phone');
    });
}
