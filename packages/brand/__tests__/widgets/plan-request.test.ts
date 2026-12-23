// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const captcha = vi.hoisted(() => ({
  reloadCaptcha: vi.fn(),
  showCaptchaFailure: vi.fn(() => false),
  captchaFieldsFrom: vi.fn(() => ({ captcha_token: 'tok', captcha_answer: '42' })),
}));
vi.mock('@duncit/captcha', () => captcha);

import { mount } from '../../src/widgets/plan-request';
import { stubFetch } from './helpers';

const copy = { sending: 'Sending', sent: 'Sent', send: 'Send request', failed: 'Failed', failedRetry: 'Retry' };

let showModal: ReturnType<typeof vi.fn>;
let close: ReturnType<typeof vi.fn>;
let addSpy: ReturnType<typeof vi.spyOn>;

interface BuildOptions {
  form?: boolean;
  select?: boolean;
  err?: boolean;
  done?: boolean;
  btn?: boolean;
}

function build(opts: BuildOptions = {}): HTMLDialogElement {
  const { form = true, select = true, err = true, done = true, btn = true } = opts;
  document.body.innerHTML = `
    <button data-plan-request="SMART" id="smart"><b id="inner">Contact for purchase</b></button>
    <button data-plan-request="AI_SMART_PLUS" id="plus">Contact for purchase</button>
    <button data-plan-request id="any">Contact us</button>
    <p id="other">x</p>
    <dialog id="d" data-graphql-url="https://api.test/gql" data-copy='${JSON.stringify(copy)}'>
      ${
        form
          ? `<form>
        ${select ? '<select name="plan"><option value="BASIC">Basic</option><option value="SMART">Smart</option><option value="AI_SMART_PLUS">AI Smart Plus</option></select>' : ''}
        <input name="name" value=" Asha " required/><input name="email" value="asha@cafe.in"/>
        <input name="phone_extension" value="+91"/><input name="phone_number" value=" 9876543210 "/>
        <textarea name="description">Two outlets, need POS and table QR</textarea>
        <button type="button" id="refresh">New code</button>
        ${btn ? '<button type="submit">Send request</button>' : ''}</form>`
          : ''
      }
      ${err ? '<p data-form-error class="hidden"></p>' : ''}
      ${done ? '<div data-plan-request-done tabindex="-1" hidden>Thanks</div>' : ''}
      <button data-plan-request-close id="x">Close</button>
    </dialog>`;
  return document.getElementById('d') as HTMLDialogElement;
}

const el = (id: string) => document.getElementById(id) as HTMLElement;
const formOf = (dialog: HTMLElement) => dialog.querySelector('form') as HTMLFormElement;
const submit = (dialog: HTMLElement) => formOf(dialog).dispatchEvent(new Event('submit', { cancelable: true }));
const planOf = (dialog: HTMLElement) => (dialog.querySelector('select[name=plan]') as HTMLSelectElement).value;
const doneOf = (dialog: HTMLElement) => dialog.querySelector('[data-plan-request-done]') as HTMLElement;

beforeEach(() => {
  vi.useFakeTimers();
  showModal = vi.fn();
  close = vi.fn();
  addSpy = vi.spyOn(document, 'addEventListener');
  HTMLDialogElement.prototype.showModal = showModal as unknown as () => void;
  HTMLDialogElement.prototype.close = close as unknown as () => void;
});
afterEach(() => {
  // mount() registers a document-level click listener; drop each test's so an earlier dialog does not answer this test's clicks.
  for (const [type, listener] of addSpy.mock.calls) document.removeEventListener(String(type), listener as EventListener);
  addSpy.mockRestore();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('plan-request mount', () => {
  it('opens the dialog with the clicked plan chosen and a clean form', () => {
    const dialog = build();
    mount(dialog);
    const name = dialog.querySelector('input[name=name]') as HTMLInputElement;
    name.value = 'dirty';
    (dialog.querySelector('[data-form-error]') as HTMLElement).textContent = 'old error';
    el('inner').click();
    expect(showModal).toHaveBeenCalledTimes(1);
    expect(planOf(dialog)).toBe('SMART');
    expect(name.value).toBe(' Asha ');
    expect(dialog.querySelector('[data-form-error]')?.textContent).toBe('');
    el('plus').click();
    expect(planOf(dialog)).toBe('AI_SMART_PLUS');
  });

  it('keeps the first plan when the opener names none', () => {
    const dialog = build();
    mount(dialog);
    el('any').click();
    expect(planOf(dialog)).toBe('BASIC');
  });

  it('closes on the close button and ignores other clicks', () => {
    const dialog = build();
    mount(dialog);
    el('other').click();
    expect(close).not.toHaveBeenCalled();
    el('x').click();
    expect(close).toHaveBeenCalledTimes(1);
  });

  it('ignores a click whose target is not an element (the document itself)', () => {
    const dialog = build();
    mount(dialog);
    document.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    expect(showModal).not.toHaveBeenCalled();
    expect(close).not.toHaveBeenCalled();
  });

  it('sends the plan, the trimmed fields and the captcha, then swaps in the thank-you', async () => {
    const dialog = build();
    const fetchMock = stubFetch({ data: { submitVenuePlanRequest: { ok: true } } });
    mount(dialog);
    el('smart').click();
    submit(dialog);
    await vi.advanceTimersByTimeAsync(0);
    const body = JSON.parse(fetchMock.mock.calls[0][1].body);
    expect(body.query).toContain('submitVenuePlanRequest');
    expect(body.variables.input).toEqual({
      plan: 'SMART',
      name: 'Asha',
      email: 'asha@cafe.in',
      phone_extension: '+91',
      phone_number: '9876543210',
      description: 'Two outlets, need POS and table QR',
      captcha_token: 'tok',
      captcha_answer: '42',
    });
    expect(formOf(dialog).hidden).toBe(true);
    expect(doneOf(dialog).hidden).toBe(false);
    expect(document.activeElement).toBe(doneOf(dialog));
  });

  it('keeps the form and shows the server\'s message when the request fails', async () => {
    const dialog = build();
    stubFetch({ errors: [{ message: 'Enter a valid 10-digit Indian mobile number' }] });
    mount(dialog);
    el('smart').click();
    submit(dialog);
    await vi.advanceTimersByTimeAsync(0);
    expect(dialog.querySelector('[data-form-error]')?.textContent).toBe('Enter a valid 10-digit Indian mobile number');
    expect(formOf(dialog).hidden).toBe(false);
    expect(doneOf(dialog).hidden).toBe(true);
  });

  it('does not send while the form is invalid', async () => {
    const dialog = build();
    const fetchMock = stubFetch({});
    mount(dialog);
    el('smart').click();
    (dialog.querySelector('input[name=name]') as HTMLInputElement).value = '';
    submit(dialog);
    await vi.advanceTimersByTimeAsync(0);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('shows the form again, with its button back, when reopened after a success', async () => {
    const dialog = build();
    stubFetch({ data: { submitVenuePlanRequest: { ok: true } } });
    mount(dialog);
    el('smart').click();
    submit(dialog);
    await vi.advanceTimersByTimeAsync(0);
    const btn = dialog.querySelector('button[type=submit]') as HTMLButtonElement;
    expect(btn.innerHTML).toContain('Sent');
    el('plus').click();
    expect(formOf(dialog).hidden).toBe(false);
    expect(doneOf(dialog).hidden).toBe(true);
    expect(btn.disabled).toBe(false);
    expect(btn.innerHTML).toBe('Send request');
  });

  it('works without a plan select, error line, thank-you panel or submit button', async () => {
    const dialog = build({ select: false, err: false, done: false, btn: false });
    const fetchMock = stubFetch({ data: { submitVenuePlanRequest: { ok: true } } });
    mount(dialog);
    el('smart').click();
    submit(dialog);
    await vi.advanceTimersByTimeAsync(0);
    expect(showModal).toHaveBeenCalled();
    expect(JSON.parse(fetchMock.mock.calls[0][1].body).variables.input.plan).toBe('');
    expect(formOf(dialog).hidden).toBe(true);
  });

  it('does nothing without a form, for a non-dialog root, or on a second mount', () => {
    mount(build({ form: false }));
    el('smart').click();
    expect(showModal).not.toHaveBeenCalled();

    document.body.innerHTML = '<div id="r"></div>';
    const div = el('r');
    mount(div);
    expect(div.dataset.cmsMounted).toBeUndefined();

    const dialog = build();
    mount(dialog);
    mount(dialog);
    el('smart').click();
    expect(showModal).toHaveBeenCalledTimes(1);
  });

  it('posts to an empty address when the dialog names none', async () => {
    const dialog = build();
    delete dialog.dataset.graphqlUrl;
    const fetchMock = stubFetch({ data: { submitVenuePlanRequest: { ok: true } } });
    mount(dialog);
    el('smart').click();
    submit(dialog);
    await vi.advanceTimersByTimeAsync(0);
    expect(fetchMock.mock.calls[0][0]).toBe('');
  });
});
