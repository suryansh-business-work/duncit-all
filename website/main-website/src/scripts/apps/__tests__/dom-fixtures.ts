/** The apps page markup the scripts work on, as the build writes it. */
import { copy } from '../../../lib/__tests__/apps-fixtures';

export const OTP_DIALOG = `
<dialog data-otp-dialog>
  <button type="button" data-otp-close>x</button>
  <form data-otp-phone novalidate>
    <input id="otpPhone" type="tel" />
    <p data-otp-error role="alert"></p>
    <div data-otp-unregistered hidden><a href="/apps/duncit">Get</a></div>
    <button type="submit">Send</button>
  </form>
  <form data-otp-code hidden novalidate>
    <p data-otp-sent></p>
    <input id="otpCode" type="text" />
    <p data-otp-error role="alert"></p>
    <p data-otp-expiry role="timer"></p>
    <button type="submit">Verify</button>
    <button type="button" data-otp-change>Change</button>
    <button type="button" data-otp-resend>Resend</button>
  </form>
</dialog>`;

export const copyScript = (): string => `<script type="application/json" id="apps-copy">${JSON.stringify(copy)}</script>`;

export const submit = (form: HTMLFormElement): void => {
  form.dispatchEvent(new Event('submit', { cancelable: true }));
};

export const type = (input: HTMLInputElement | HTMLTextAreaElement, value: string): void => {
  input.value = value;
  input.dispatchEvent(new Event('input'));
};
