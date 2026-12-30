// @vitest-environment jsdom
/**
 * A visitor's whole way through a survey on duncit.com: the anonymous kind
 * (straight to the thanks) and the email-verified kind (the code, a resend,
 * the thanks), driven through the page the way a person would.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { animate } from 'animejs';
import { reloadCaptcha } from '@duncit/captcha';
import { options, question, survey } from '../../../lib/survey/__tests__/fixtures';
import { startSurveyPage } from '../page';
import {
  $,
  RESUME_KEY,
  SESSION,
  SURVEY_ADDRESS,
  buttonWith,
  deferred,
  fakeApi,
  mountPage,
  ok,
  otp,
  press,
  settle,
  textOf,
  trackDocumentListeners,
  typeInto,
} from './harness';

vi.mock('animejs', async () => (await import('./harness')).animeMock());
vi.mock('@duncit/captcha', async (importOriginal) => (await import('./harness')).captchaSpies(await importOriginal()));

let untrack: () => void;
let errors: ReturnType<typeof vi.spyOn>;
let warnings: ReturnType<typeof vi.spyOn>;

beforeEach(() => {
  vi.useFakeTimers();
  untrack = trackDocumentListeners();
  sessionStorage.clear();
  history.replaceState(null, '', `${SURVEY_ADDRESS}?utm_source=newsletter`);
  mountPage();
  errors = vi.spyOn(console, 'error').mockImplementation(() => undefined);
  warnings = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
});

afterEach(() => {
  untrack();
  errors.mockRestore();
  warnings.mockRestore();
  vi.clearAllMocks();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

const open = async (): Promise<void> => {
  await startSurveyPage();
  await settle();
};

const resume = () => JSON.parse(sessionStorage.getItem(RESUME_KEY) ?? 'null') as { step: number; answers: object; submitted: object | null; session: object | null } | null;

describe('an anonymous survey, start to thanks', () => {
  const anonymous = survey({
    cover_image_url: 'https://cdn.duncit.test/cover.jpg',
    questions: [
      question('q1', 'SINGLE_CHOICE', { required: true, title: 'How did you hear of us?', options: options('a', 'b', 'c') }),
      question('s1', 'SECTION', { title: 'About your space', description: 'A few words about it', image_url: 'https://cdn.duncit.test/part.jpg' }),
      question('q2', 'SHORT_TEXT', { title: 'What do people love there?' }),
      question('q3', 'RATING', { required: true, title: 'How was the visit?', scale_max: 5 }),
    ],
  });

  it('welcomes the visitor and counts the view once', async () => {
    const api = fakeApi(anonymous);
    await open();

    expect(document.title).toBe('Venue survey | Survey');
    expect(textOf('#surveyScreen h1')).toBe('Venue survey');
    expect($('#surveyScreen img.sv-cover').getAttribute('src')).toBe('https://cdn.duncit.test/cover.jpg');
    expect(textOf('#surveyScreen')).toContain('Tell us about your space');
    expect(textOf('#surveyScreen')).toContain('3 questions');
    expect(textOf('#surveyScreen')).toContain('About 1 min');
    expect(textOf('#surveyScreen')).toContain('No sign-up needed. Your answers stay anonymous.');
    expect($('[data-survey-progress]').hidden).toBe(true);
    expect(document.activeElement).toBe(buttonWith('Start'));
    expect(api.of('PublicExternalSurvey')).toEqual([{ code: 'Ab12Cd34Ef' }]);
    expect(api.of('RecordExternalSurveyView')).toEqual([{ code: 'Ab12Cd34Ef' }]);
    expect(api.calls[0].url).toBe('https://api.duncit.test/graphql');
    expect(vi.mocked(animate)).toHaveBeenCalledWith($('[data-survey-logo]'), expect.objectContaining({ duration: 700 }));
  });

  it('walks every screen, keeps the answers and sends them with the human check', async () => {
    const api = fakeApi(anonymous);
    await open();

    buttonWith('Start').click();
    await settle();
    expect(textOf('#surveyScreen .sv-count')).toBe('Question 1 of 3Required');
    expect(textOf('#surveyScreen h2')).toBe('How did you hear of us?');
    expect($('[data-survey-progress]').hidden).toBe(false);
    expect(textOf('[data-survey-progress-label]')).toBe('0% complete');

    // Next with nothing picked: the error sits on this question, and nothing is sent.
    buttonWith('Next').click();
    await settle();
    expect(textOf('#q-q1-error')).toBe('Please answer this question.');
    expect(api.ops()).toEqual(['PublicExternalSurvey', 'RecordExternalSurveyView']);

    // A letter picks the option; a single pick moves on by itself.
    const picked = press('b');
    expect(picked.defaultPrevented).toBe(true);
    expect($<HTMLInputElement>('input[value="b"]').checked).toBe(true);
    expect(textOf('#q-q1-error')).toBe('');
    expect(textOf('[data-survey-progress-label]')).toBe('33% complete');
    expect($('[data-survey-progress-track]').getAttribute('aria-valuenow')).toBe('33');
    expect($('[data-survey-progress-bar]').style.width).toBe('33%');
    await vi.advanceTimersByTimeAsync(420);
    await settle();
    expect(textOf('#surveyScreen h2')).toBe('About your space');
    expect(textOf('#surveyScreen')).toContain('A few words about it');
    expect($('#surveyScreen img.sv-q-image').getAttribute('src')).toBe('https://cdn.duncit.test/part.jpg');

    // The answers so far are saved once typing rests, on a response started for them.
    await vi.advanceTimersByTimeAsync(800);
    await settle();
    expect(api.of('StartExternalSurvey')).toEqual([{ input: { code: 'Ab12Cd34Ef', tracking: expect.objectContaining({ utm_source: 'newsletter', device: 'DESKTOP' }) } }]);
    expect(api.of('SaveExternalSurveyProgress')).toEqual([{ input: { ...SESSION, answers: [{ qid: 'q1', value: 'b' }] } }]);
    expect(resume()).toMatchObject({ step: 2, answers: { q1: { value: 'b' } }, session: SESSION });

    // Enter anywhere on a section card goes on.
    press('Enter', {}, document.body);
    await settle();
    expect(textOf('#surveyScreen .sv-count')).toBe('Question 2 of 3Optional');
    expect(buttonWith('Skip')).toBeTruthy();

    // Typing: letters belong to the field, and the optional question's Skip turns into Next.
    const field = $<HTMLInputElement>('#surveyScreen input');
    expect(field.placeholder).toBe('Type your answer here');
    typeInto(field, 'The light');
    expect(buttonWith('Next')).toBeTruthy();
    expect(press('a', {}, field).defaultPrevented).toBe(false);
    press('Enter', {}, field);
    await settle();
    expect(textOf('#surveyScreen .sv-count')).toBe('Question 3 of 3Required');

    // A digit gives the stars; the pick moves on to the finish.
    press('4');
    expect(document.querySelectorAll('#surveyScreen .sv-star.is-lit')).toHaveLength(4);
    await vi.advanceTimersByTimeAsync(420);
    await settle();
    expect($('#surveyFinish').hidden).toBe(false);
    expect($('#surveyScreen').hidden).toBe(true);
    expect($('[data-survey-auth-fields]').hidden).toBe(true);
    expect(textOf('[data-survey-finish-text]')).toBe('One quick check that you are a person, and your answers are on their way.');
    expect(document.activeElement).toBe($('[data-survey-finish-title]'));
    expect(textOf('[data-survey-progress-label]')).toBe('100% complete');
    expect(vi.mocked(reloadCaptcha)).toHaveBeenCalledWith($('#surveyFinish'));

    // Sending: the button says so while the answers travel.
    const held = deferred<ReturnType<typeof ok>>();
    api.handlers.SubmitExternalSurvey = () => held.promise;
    $<HTMLFormElement>('#surveyFinish').requestSubmit();
    await settle();
    const send = $<HTMLButtonElement>('[data-survey-finish-submit]');
    expect(send.disabled).toBe(true);
    expect(send.getAttribute('aria-busy')).toBe('true');
    expect(textOf('[data-survey-finish-submit] [data-label]')).toBe('Sending');

    held.resolve(ok({ submitExternalSurvey: { status: 'SUBMITTED', needs_verification: false, email: null, otp: null } }));
    await settle();
    expect(api.of('SubmitExternalSurvey')).toEqual([
      {
        input: {
          ...SESSION,
          answers: [
            { qid: 'q1', value: 'b' },
            { qid: 'q2', value: 'The light' },
            { qid: 'q3', value: '4' },
          ],
          captcha_token: 'tok-1',
          captcha_answer: '7k2p',
        },
      },
    ]);
    expect(send.disabled).toBe(false);
    expect(textOf('[data-survey-finish-submit] [data-label]')).toBe('Send my answers');

    // The thanks: the survey's own words are blank, so the page's own are shown; no email note.
    expect($('#surveyThanks').hidden).toBe(false);
    expect(textOf('[data-survey-thanks-title]')).toBe('Thank you!');
    expect(textOf('[data-survey-thanks-text]')).toBe('Your answers are in. We really appreciate the time you gave us.');
    expect($('[data-survey-thanks-note]').hidden).toBe(true);
    expect($('[data-survey-thanks-actions]').children).toHaveLength(0);
    expect($('[data-survey-progress]').hidden).toBe(true);
    expect(document.activeElement).toBe($('#surveyThanks'));
    expect($('[data-survey-check-path]').style.strokeDasharray).toBe('64');
    expect(vi.mocked(animate)).toHaveBeenCalledWith(expect.arrayContaining([expect.any(HTMLSpanElement)]), expect.objectContaining({ duration: 1600 }));
    expect($('[data-survey-confetti]').children).toHaveLength(0);
    expect(resume()).toBeNull();
    expect(errors).not.toHaveBeenCalled();
  });

  it('goes back a screen, and from the first question back to the welcome to carry on', async () => {
    fakeApi(anonymous);
    await open();
    buttonWith('Start').click();
    await settle();
    press('a');
    buttonWith('Back').click();
    await settle();
    expect(textOf('#surveyScreen h1')).toBe('Venue survey');
    expect(buttonWith('Carry on where you left off')).toBeTruthy();
    expect($('[data-survey-progress]').hidden).toBe(true);

    buttonWith('Carry on').click();
    await settle();
    expect(textOf('#surveyScreen h2')).toBe('How did you hear of us?');
    expect($<HTMLInputElement>('input[value="a"]').checked).toBe(true);
  });

  it('takes the finish card back to the last question', async () => {
    fakeApi(anonymous);
    sessionStorage.setItem(RESUME_KEY, JSON.stringify({ session: null, answers: { q1: { value: 'a' }, q3: { value: '5' } }, step: 4, submitted: null }));
    await open();
    buttonWith('Carry on').click();
    await settle();
    expect(textOf('#surveyScreen h2')).toBe('How was the visit?');
    press('Enter', {}, document.body);
    await settle();
    expect($('#surveyFinish').hidden).toBe(false);

    $<HTMLButtonElement>('[data-survey-finish-back]').click();
    await settle();
    expect($('#surveyScreen').hidden).toBe(false);
    expect(textOf('#surveyScreen h2')).toBe('How was the visit?');
    expect(document.querySelectorAll('#surveyScreen .sv-star.is-lit')).toHaveLength(5);
  });
});

describe('an email-verified survey, start to thanks', () => {
  const verified = survey({
    mode: 'AUTH',
    description: '',
    thank_you_title: 'Cheers',
    thank_you_message: 'See you soon',
    cta_label: 'Visit Duncit',
    cta_url: 'https://duncit.com/',
    questions: [question('q1', 'EMAIL', { required: true, title: 'Your work email' }), question('q2', 'LONG_TEXT', { title: 'Anything else?' })],
  });

  const toFinish = async (): Promise<void> => {
    await open();
    press('Enter', {}, document.body);
    await settle();
    const email = $<HTMLInputElement>('#surveyScreen input');
    typeInto(email, 'me@venue.in');
    press('Enter', {}, email);
    await settle();
    typeInto($<HTMLTextAreaElement>('#surveyScreen textarea'), 'hi');
    press('Enter', { ctrlKey: true }, $('#surveyScreen textarea'));
    await settle();
  };

  it('checks each answer before moving on, with the textarea keeping its Enter', async () => {
    fakeApi(verified);
    await open();
    expect(textOf('#surveyScreen')).toContain('At the end we ask for your email');
    expect(document.querySelector('#surveyScreen .sv-text:not(.text-sm)')).toBeNull();

    press('Enter', {}, document.body);
    await settle();
    const email = $<HTMLInputElement>('#surveyScreen input');
    expect(email.type).toBe('email');
    typeInto(email, 'not-an-email');
    press('Enter', {}, email);
    await settle();
    expect(textOf('#q-q1-error')).toBe('Enter a valid email address.');
    expect(document.activeElement).toBe(email);

    typeInto(email, 'me@venue.in');
    expect(textOf('#q-q1-error')).toBe('');
    press('Enter', {}, email);
    await settle();
    const box = $<HTMLTextAreaElement>('#surveyScreen textarea');
    expect(textOf('#surveyScreen .sv-counter')).toBe('5000 characters left');
    typeInto(box, 'hi');
    expect(textOf('#surveyScreen .sv-counter')).toBe('4998 characters left');
    expect(press('Enter', {}, box).defaultPrevented).toBe(false);
    expect(press('x', {}, box).defaultPrevented).toBe(false);
    await settle();
    expect($('#surveyScreen textarea')).toBe(box);

    press('Enter', { metaKey: true }, box);
    await settle();
    expect($('#surveyFinish').hidden).toBe(false);
  });

  it('asks for the email, sends the code, resends it after the wait and confirms it', async () => {
    const api = fakeApi(verified);
    await toFinish();
    expect($('[data-survey-auth-fields]').hidden).toBe(false);
    expect(textOf('[data-survey-finish-text]')).toContain('We will email you a code');
    const email = $<HTMLInputElement>('input[name="email"]');
    const name = $<HTMLInputElement>('input[name="name"]');
    expect(document.activeElement).toBe(email);

    // A wrong email and a name past its limit are caught before anything is sent.
    email.value = 'nope';
    $<HTMLFormElement>('#surveyFinish').requestSubmit();
    await settle();
    expect(textOf('[data-survey-email-error]')).toBe('Enter a valid email address.');
    name.value = 'A'.repeat(121);
    $<HTMLFormElement>('#surveyFinish').requestSubmit();
    await settle();
    expect(textOf('[data-survey-finish-error]')).toBe('Keep your name under 120 characters.');
    expect(textOf('[data-survey-email-error]')).toBe('');
    expect(api.of('SubmitExternalSurvey')).toEqual([]);

    api.handlers.SubmitExternalSurvey = () =>
      ok({ submitExternalSurvey: { status: 'PENDING', needs_verification: true, email: 'asha@example.com', otp: otp({ expires_in_minutes: 10, resend_after_seconds: 30 }) } });
    name.value = ' Asha ';
    email.value = ' Asha@Example.com ';
    $<HTMLFormElement>('#surveyFinish').requestSubmit();
    await settle();
    expect(api.of('SubmitExternalSurvey')[0]).toEqual({
      input: {
        ...SESSION,
        answers: [
          { qid: 'q1', value: 'me@venue.in' },
          { qid: 'q2', value: 'hi' },
        ],
        email: 'asha@example.com',
        name: 'Asha',
        captcha_token: 'tok-1',
        captcha_answer: '7k2p',
      },
    });

    // The code screen: where it went, how long it works, and the wait before another.
    expect($('#surveyCode').hidden).toBe(false);
    expect(textOf('[data-survey-code-text]')).toBe('We sent a 6-digit code to asha@example.com.');
    expect(textOf('[data-survey-code-note]')).toBe('The code works for 10 minutes.');
    const resend = $<HTMLButtonElement>('[data-survey-code-resend]');
    expect(resend.disabled).toBe(true);
    expect(resend.textContent).toBe('Resend in 0:30');
    expect(textOf('[data-survey-code-expiry]')).toBe('');
    expect(document.activeElement).toBe($('input[name="code"]'));
    expect(resume()).toMatchObject({ submitted: { email: 'asha@example.com', needsCode: true } });

    await vi.advanceTimersByTimeAsync(29_000);
    expect(resend.textContent).toBe('Resend in 0:01');
    await vi.advanceTimersByTimeAsync(1000);
    expect(resend.disabled).toBe(false);
    expect(resend.textContent).toBe('Send a new code');

    api.handlers.ResendExternalSurveyCode = () => ok({ resendExternalSurveyCode: otp({ sent: false, test_code: '123456' }) });
    resend.click();
    await settle();
    expect(api.of('ResendExternalSurveyCode')).toEqual([{ input: SESSION }]);
    expect(textOf('[data-survey-code-note]')).toBe('A new code is on its way. Test code: 123456');

    // The code: its shape is checked here, its value by the API.
    const code = $<HTMLInputElement>('input[name="code"]');
    code.value = '12ab';
    $<HTMLFormElement>('#surveyCode').requestSubmit();
    await settle();
    expect(textOf('[data-survey-code-error]')).toBe('Enter the 6-digit code from the email.');
    expect(api.of('VerifyExternalSurveyEmail')).toEqual([]);

    api.handlers.VerifyExternalSurveyEmail = () => ok({ verifyExternalSurveyEmail: { verified: false, email: null } });
    code.value = '000000';
    $<HTMLFormElement>('#surveyCode').requestSubmit();
    await settle();
    expect(textOf('[data-survey-code-error]')).toBe('Enter the 6-digit code from the email.');

    const held = deferred<ReturnType<typeof ok>>();
    api.handlers.VerifyExternalSurveyEmail = () => held.promise;
    code.value = ' 123456 ';
    $<HTMLFormElement>('#surveyCode').requestSubmit();
    await settle();
    expect(textOf('[data-survey-code-verify] [data-label]')).toBe('Checking');
    expect($<HTMLButtonElement>('[data-survey-code-verify]').disabled).toBe(true);
    held.resolve(ok({ verifyExternalSurveyEmail: { verified: true, email: 'asha@example.com' } }));
    await settle();
    expect(api.of('VerifyExternalSurveyEmail').at(-1)).toEqual({ input: { ...SESSION, code: '123456' } });
    expect(textOf('[data-survey-code-verify] [data-label]')).toBe('Confirm my email');

    // The thanks in the survey's own words, the copy promised, and its link.
    expect($('#surveyThanks').hidden).toBe(false);
    expect(textOf('[data-survey-thanks-title]')).toBe('Cheers');
    expect(textOf('[data-survey-thanks-text]')).toBe('See you soon');
    expect($('[data-survey-thanks-note]').hidden).toBe(false);
    expect(textOf('[data-survey-thanks-note] span')).toBe('We have emailed you a copy of your answers.');
    const cta = $<HTMLAnchorElement>('[data-survey-thanks-actions] a');
    expect(cta.getAttribute('href')).toBe('https://duncit.com/');
    expect(cta.getAttribute('rel')).toBe('noopener');
    expect(cta.textContent?.trim()).toBe('Visit Duncit');
    expect(resume()).toBeNull();
    expect(errors).not.toHaveBeenCalled();
  });

  it('leaves the code for later: the answers stay, and the code screen is one reload away', async () => {
    const api = fakeApi(verified);
    await toFinish();
    api.handlers.SubmitExternalSurvey = () => ok({ submitExternalSurvey: { status: 'PENDING', needs_verification: true, email: null, otp: otp({ sent: false }) } });
    $<HTMLInputElement>('input[name="email"]').value = 'asha@example.com';
    $<HTMLFormElement>('#surveyFinish').requestSubmit();
    await settle();
    expect(api.of('SubmitExternalSurvey')[0]).toMatchObject({ input: { email: 'asha@example.com' } });
    expect(api.of('SubmitExternalSurvey')[0].input).not.toHaveProperty('name');
    expect(textOf('[data-survey-code-text]')).toBe('We sent a 6-digit code to asha@example.com.');
    expect(textOf('[data-survey-code-note]')).toBe('We could not send the code just now. Try sending a new one.');
    expect($<HTMLButtonElement>('[data-survey-code-resend]').disabled).toBe(false);

    $<HTMLButtonElement>('[data-survey-code-later]').click();
    expect($('#surveyThanks').hidden).toBe(false);
    expect(textOf('[data-survey-thanks-note] span')).toBe('Your answers are saved. Confirm your email with the code we sent to get a copy of them.');
    expect(resume()).toMatchObject({ submitted: { email: 'asha@example.com', needsCode: true } });
  });
});
