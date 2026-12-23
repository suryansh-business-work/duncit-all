/**
 * CMS widget `plan-request`: "Contact for purchase" on the venue plans. Every
 * element on the page marked `[data-plan-request]` (its value is a plan key)
 * opens the one dialog with that plan chosen. The visitor gives a name, a
 * mobile number, an email and what the venue needs; the browser checks each
 * field first (the same rules the server keeps), then the request goes to the
 * Venues portal through `submitVenuePlanRequest`, which also alerts the venues
 * team on Slack and emails the visitor a copy.
 *
 * Root: the `<dialog>`, with
 *   - `data-graphql-url` — where to POST;
 *   - `data-copy` — JSON `{ sending, sent, send, failed, failedRetry }`;
 *   - a `<form>` with `plan` (a select), `name`, `email`, `phone_extension`,
 *     `phone_number`, `description` and the captcha widget;
 *   - an error line `[data-form-error]`, a thank-you panel
 *     `[data-plan-request-done]` shown once it lands, and close buttons
 *     `[data-plan-request-close]` OUTSIDE the form.
 */
import { captchaFieldsFrom } from '@duncit/captcha';
import { claimRoot, detach, formText, readJson, showError } from './dom';
import { submitForm, type SubmitCopy } from './form-submit';

const SUBMIT_PLAN_REQUEST =
  'mutation RequestPlan($input: SubmitVenuePlanRequestInput!) { submitVenuePlanRequest(input: $input) { ok message } }';

interface RequestCopy {
  sending: string;
  sent: string;
  send: string;
  failed: string;
  failedRetry: string;
}

export function mount(root: HTMLElement): void {
  if (!(root instanceof HTMLDialogElement) || !claimRoot(root)) return;
  const dialog = root;
  const form = dialog.querySelector('form');
  if (!form) return;
  const url = dialog.dataset.graphqlUrl ?? '';
  const copy = readJson<RequestCopy>(dialog.dataset.copy);
  const submitCopy: SubmitCopy = { busy: copy.sending, done: copy.sent, idle: copy.send, failed: copy.failed, failedRetry: copy.failedRetry };
  const errBox = dialog.querySelector<HTMLElement>('[data-form-error]');
  const done = dialog.querySelector<HTMLElement>('[data-plan-request-done]');
  const plan = form.querySelector<HTMLSelectElement>('select[name="plan"]');
  // The submit button, not the first one: the captcha's refresh button can come first.
  const submitBtn = form.querySelector<HTMLButtonElement>('button[type="submit"]');
  const idleLabel = submitBtn?.innerHTML ?? '';

  const showForm = (visible: boolean) => {
    form.hidden = !visible;
    if (done) done.hidden = visible;
  };

  document.addEventListener('click', (event) => {
    const target = event.target instanceof Element ? event.target : null;
    const opener = target?.closest<HTMLElement>('[data-plan-request]');
    if (opener) {
      form.reset();
      if (plan && opener.dataset.planRequest) plan.value = opener.dataset.planRequest;
      showError(errBox, null);
      showForm(true);
      if (submitBtn) {
        submitBtn.disabled = false;
        submitBtn.innerHTML = idleLabel;
      }
      dialog.showModal();
      return;
    }
    if (target?.closest('[data-plan-request-close]')) dialog.close();
  });

  form.addEventListener('submit', (event) => {
    event.preventDefault();
    showError(errBox, null);
    if (!form.reportValidity()) return;
    const data = new FormData(form);
    const input = {
      plan: formText(data, 'plan'),
      name: formText(data, 'name'),
      email: formText(data, 'email'),
      phone_extension: formText(data, 'phone_extension'),
      phone_number: formText(data, 'phone_number'),
      description: formText(data, 'description'),
      ...captchaFieldsFrom(form),
    };
    detach(
      submitForm(form, errBox, { url, query: SUBMIT_PLAN_REQUEST, input, field: 'submitVenuePlanRequest' }, submitCopy).then(() => {
        // submitForm shows the error itself; only a landed request swaps in the thank-you.
        if (errBox?.textContent) return;
        showForm(false);
        done?.focus();
      }),
      'plan-request'
    );
  });
}
