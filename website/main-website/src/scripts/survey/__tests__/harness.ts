/**
 * What the survey page tests share: the page's markup as respond.astro builds
 * it, the English copy the build bakes into data-copy, and a stand-in for the
 * API that answers each GraphQL operation by name and records what it was sent.
 */
import { vi } from 'vitest';
import { OTP_TIMER_BUNDLE, SURVEY_PUBLIC_BUNDLE, flattenCatalogue } from '@duncit/i18n';
import { SURVEY_COPY_KEYS, type SurveyCopy } from '../../../lib/survey/copy';
import type { PublicSurvey, SurveyOtp } from '../../../lib/survey/api';

const flat = flattenCatalogue(SURVEY_PUBLIC_BUNDLE);

/** The copy the build writes into data-copy, in English. */
export const COPY: SurveyCopy = Object.fromEntries(SURVEY_COPY_KEYS.map((key) => [key, String(flat[`surveyPublic.${key}`])]));

export const SURVEY_ADDRESS = '/survey/for-venue/Ab12Cd34Ef';
export const GRAPHQL_URL = 'https://api.duncit.test/graphql';
export const SESSION = { response_id: 'resp-1', token: 'secret-1' };
export const RESUME_KEY = 'duncit.survey.Ab12Cd34Ef.resume';
export const VIEWED_KEY = 'duncit.survey.Ab12Cd34Ef.viewed';

/** respond.astro's body, as built: the parts the scripts look up, the captcha's two inputs included. */
export const MARKUP = `
<div id="surveyApp" data-graphql="${GRAPHQL_URL}">
  <header>
    <a href="/" data-survey-logo>Duncit</a>
    <div data-survey-progress hidden>
      <div role="progressbar" aria-valuenow="0" data-survey-progress-track><div data-survey-progress-bar></div></div>
      <span data-survey-progress-label></span>
    </div>
  </header>
  <main>
    <section id="surveyScreen" tabindex="-1"><div role="status">Loading the survey</div></section>
    <form id="surveyFinish" novalidate hidden>
      <h2 data-survey-finish-title tabindex="-1">Almost done</h2>
      <p data-survey-finish-text></p>
      <div data-survey-auth-fields hidden>
        <input name="name" type="text" />
        <input name="email" type="email" />
        <span data-survey-email-error></span>
      </div>
      <div data-captcha-root>
        <input type="hidden" name="captcha_token" value="tok-1" />
        <input name="captcha_answer" value=" 7k2p " />
      </div>
      <p data-survey-finish-error></p>
      <button type="button" data-survey-finish-back>Back</button>
      <button type="submit" data-survey-finish-submit><span data-label>Send my answers</span></button>
    </form>
    <form id="surveyCode" novalidate hidden>
      <p data-survey-code-text></p>
      <input name="code" type="text" />
      <p data-survey-code-note></p>
      <p role="timer" data-survey-code-expiry data-copy='${JSON.stringify(OTP_TIMER_BUNDLE.otpTimer)}'></p>
      <p data-survey-code-error></p>
      <button type="submit" data-survey-code-verify><span data-label>Confirm my email</span></button>
      <button type="button" data-survey-code-resend>Send a new code</button>
      <button type="button" data-survey-code-later>I will do it later</button>
    </form>
    <section id="surveyThanks" tabindex="-1" hidden>
      <div data-survey-confetti></div>
      <svg data-survey-check><path d="M27 45 l12 12 l23 -25" data-survey-check-path></path></svg>
      <h2 data-survey-thanks-title></h2>
      <p data-survey-thanks-text></p>
      <p data-survey-thanks-note hidden><span></span></p>
      <div data-survey-thanks-actions></div>
    </section>
  </main>
</div>`;

/** Draws the page's markup with its copy; jsdom has no SVG geometry, so the tick's length is given. */
export function mountPage(markup = MARKUP, copy: SurveyCopy = COPY): void {
  document.body.innerHTML = markup;
  const app = document.getElementById('surveyApp');
  if (app) app.dataset.copy = JSON.stringify(copy);
  const path = document.querySelector('[data-survey-check-path]');
  if (path) Object.assign(path, { getTotalLength: () => 64 });
}

type GraphqlPayload = { data?: unknown; errors?: { message: string; extensions?: { code?: string; fields?: Record<string, string> } }[] };
export type Handler = (variables: Record<string, unknown>) => GraphqlPayload | Promise<GraphqlPayload>;

export const ok = (data: unknown): GraphqlPayload => ({ data });
export const refused = (code: string, message = `Refused: ${code}`, fields?: Record<string, string>): GraphqlPayload => ({
  errors: [{ message, extensions: { code, ...(fields ? { fields } : {}) } }],
});

export const otp = (extra: Partial<SurveyOtp> = {}): SurveyOtp => ({
  sent: true,
  expires_at: null,
  resend_after_seconds: 0,
  expires_in_minutes: 0,
  test_code: null,
  error: null,
  ...extra,
});

/** A promise and the hands that settle it, to hold a call in flight. */
export function deferred<T>(): { promise: Promise<T>; resolve: (value: T) => void } {
  let resolve: (value: T) => void = () => undefined;
  const promise = new Promise<T>((done) => {
    resolve = done;
  });
  return { promise, resolve };
}

/** The API stand-in: `handlers` can be swapped mid-test; `of(op)` lists the variables each call carried. */
export function fakeApi(survey: PublicSurvey | null, overrides: Record<string, Handler> = {}) {
  const calls: { url: string; op: string; variables: Record<string, unknown> }[] = [];
  const handlers: Record<string, Handler> = {
    PublicExternalSurvey: () => (survey ? ok({ publicExternalSurvey: survey }) : refused('NOT_FOUND')),
    RecordExternalSurveyView: () => ok({ recordExternalSurveyView: true }),
    StartExternalSurvey: () => ok({ startExternalSurvey: SESSION }),
    SaveExternalSurveyProgress: () => ok({ saveExternalSurveyProgress: { progress: 50, answered_count: 1 } }),
    SubmitExternalSurvey: () => ok({ submitExternalSurvey: { status: 'SUBMITTED', needs_verification: false, email: null, otp: null } }),
    ResendExternalSurveyCode: () => ok({ resendExternalSurveyCode: otp() }),
    VerifyExternalSurveyEmail: () => ok({ verifyExternalSurveyEmail: { verified: true, email: 'asha@example.com' } }),
    ...overrides,
  };
  const fetch = vi.fn(async (url: string, init: { body: string }) => {
    const { query, variables } = JSON.parse(init.body) as { query: string; variables: Record<string, unknown> };
    const op = /(?:query|mutation)\s+(\w+)/.exec(query)?.[1] ?? '';
    calls.push({ url, op, variables });
    const payload = await handlers[op](variables);
    return { status: 200, json: async () => payload };
  });
  vi.stubGlobal('fetch', fetch);
  return {
    handlers,
    calls,
    ops: () => calls.map((call) => call.op),
    of: (op: string) => calls.filter((call) => call.op === op).map((call) => call.variables),
  };
}

/** Lets every pending promise and zero-delay timer run (the tests use fake timers). */
export async function settle(): Promise<void> {
  for (let round = 0; round < 4; round += 1) await vi.advanceTimersByTimeAsync(0);
}

export const $ = <T extends Element = HTMLElement>(selector: string): T => {
  const found = document.querySelector<T>(selector);
  if (!found) throw new Error(`no ${selector} on the page`);
  return found;
};

export const textOf = (selector: string): string => $(selector).textContent?.trim() ?? '';

/** The button on the screen card whose words include `words`. */
export function buttonWith(words: string, root: ParentNode = $('#surveyScreen')): HTMLButtonElement {
  const found = [...root.querySelectorAll('button')].find((each) => each.textContent?.includes(words));
  if (!found) throw new Error(`no button saying ${words}`);
  return found;
}

/** A key press where the keyboard is (or on `target`); returns the event to read defaultPrevented. */
export function press(key: string, options: KeyboardEventInit = {}, target: Element = document.activeElement ?? document.body): KeyboardEvent {
  const event = new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true, ...options });
  target.dispatchEvent(event);
  return event;
}

/** Types into a field the way a person does: the value, then an input event. */
export function typeInto(field: HTMLInputElement | HTMLTextAreaElement, value: string): void {
  field.value = value;
  field.dispatchEvent(new Event('input', { bubbles: true }));
}

/** Every keydown listener the page adds to the document, so each test can take its page's away. */
export function trackDocumentListeners(): () => void {
  const added: [string, EventListenerOrEventListenerObject][] = [];
  const add = document.addEventListener.bind(document);
  const spy = vi.spyOn(document, 'addEventListener').mockImplementation((type, listener, options) => {
    if (listener) added.push([type, listener]);
    add(type, listener, options);
  });
  return () => {
    for (const [type, listener] of added) document.removeEventListener(type, listener);
    spy.mockRestore();
  };
}

type AnimeParams = Record<string, unknown> & { onComplete?: () => void };

/**
 * animejs as the page uses it: `animate` runs every function-valued property
 * for each target (the way anime asks them per element) and finishes at once,
 * so `onComplete` runs; `stagger` hands back a per-index delay.
 */
export function animeMock() {
  return {
    animate: vi.fn((targets: Element | Iterable<Element>, params: AnimeParams) => {
      const list = targets instanceof Element ? [targets] : [...targets];
      for (const [name, value] of Object.entries(params)) {
        if (name !== 'onComplete' && typeof value === 'function') list.forEach((target, index) => value(target, index));
      }
      params.onComplete?.();
      return {};
    }),
    stagger: vi.fn((step: number) => (_target: unknown, index: number) => step * index),
  };
}

/** The captcha's real DOM helpers, each wrapped in a spy so a test can see the page call it. */
export function captchaSpies(real: typeof import('@duncit/captcha')) {
  return {
    ...real,
    captchaFieldsFrom: vi.fn(real.captchaFieldsFrom),
    reloadCaptcha: vi.fn(real.reloadCaptcha),
    showCaptchaFailure: vi.fn(real.showCaptchaFailure),
  };
}

/** Asks for less motion, the way a visitor's system setting does. */
export function preferReducedMotion(): void {
  vi.stubGlobal('matchMedia', (query: string) => ({ matches: query === '(prefers-reduced-motion: reduce)', media: query }));
}
