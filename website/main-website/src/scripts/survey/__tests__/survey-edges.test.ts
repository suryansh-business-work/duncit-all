// @vitest-environment jsdom
/**
 * The survey page off the happy path: surveys that are closed, missing or
 * fail to load, a tab that remembers where it was, saves and submits the API
 * refuses, the keyboard's limits, and a visitor who asked for less motion.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { animate } from 'animejs';
import { showCaptchaFailure } from '@duncit/captcha';
import type { PublicSurvey } from '../../../lib/survey/api';
import { options, question, survey } from '../../../lib/survey/__tests__/fixtures';
import { startSurveyPage } from '../page';
import {
  $,
  RESUME_KEY,
  SESSION,
  SURVEY_ADDRESS,
  VIEWED_KEY,
  buttonWith,
  deferred,
  fakeApi,
  mountPage,
  ok,
  preferReducedMotion,
  press,
  refused,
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
  history.replaceState(null, '', SURVEY_ADDRESS);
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

const remember = (resume: object): void => sessionStorage.setItem(RESUME_KEY, JSON.stringify({ session: null, answers: {}, step: 0, submitted: null, ...resume }));
const resume = () => JSON.parse(sessionStorage.getItem(RESUME_KEY) ?? 'null') as { session: object | null } | null;

/** One optional text question: the shortest way to the finish. */
const oneQuestion = (extra: Partial<PublicSurvey> = {}) => survey({ questions: [question('q1', 'SHORT_TEXT', { title: 'Say anything' })], ...extra });

/** Welcome, a typed answer, then the finish card. */
const answerAndFinish = async (): Promise<void> => {
  await open();
  press('Enter', {}, document.body);
  await settle();
  const field = $<HTMLInputElement>('#surveyScreen input');
  typeInto(field, 'hello');
  press('Enter', {}, field);
  await settle();
};

const submitFinish = async (): Promise<void> => {
  $<HTMLFormElement>('#surveyFinish').requestSubmit();
  await settle();
};

describe('surveys that take no answers, or are not there', () => {
  it.each([
    ['CLOSED', 'This survey is closed'],
    ['EXPIRED', 'This survey has ended'],
    ['FULL', 'This survey is full'],
    [null, 'This survey is closed'],
  ])('shows the closed screen for reason %s, with a way home and no view counted', async (reason, title) => {
    const api = fakeApi(oneQuestion({ accepting: false, closed_reason: reason }));
    await open();
    expect(textOf('#surveyScreen h1')).toBe(title);
    expect($<HTMLAnchorElement>('#surveyScreen a').getAttribute('href')).toBe('/');
    expect(document.activeElement).toBe($('#surveyScreen a'));
    expect(api.ops()).toEqual(['PublicExternalSurvey']);
    expect(press('Enter', {}, document.body).defaultPrevented).toBe(false);
  });

  it('says the survey is not here when the API knows no such code', async () => {
    fakeApi(null);
    await open();
    expect(textOf('#surveyScreen h1')).toBe('This survey is not here');
    expect(textOf('#surveyScreen a')).toBe('Go to Duncit');
    expect(document.activeElement).toBe($('#surveyScreen a'));
  });

  it('does not ask the API about an address that names no survey', async () => {
    const api = fakeApi(oneQuestion());
    history.replaceState(null, '', '/survey/respond');
    await open();
    expect(textOf('#surveyScreen h1')).toBe('This survey is not here');
    expect(api.calls).toEqual([]);
  });

  it('does nothing on a page without the survey app', async () => {
    const api = fakeApi(oneQuestion());
    document.body.innerHTML = '<p>Another page</p>';
    await open();
    expect(document.body.innerHTML).toBe('<p>Another page</p>');
    expect(api.calls).toEqual([]);
  });

  it('asks the page itself when the build gave no API address', async () => {
    const api = fakeApi(oneQuestion());
    $('#surveyApp').removeAttribute('data-graphql');
    await open();
    expect(api.calls[0].url).toBe('');
  });
});

describe('a survey that fails to load', () => {
  it('offers a retry that reloads the page', async () => {
    const reload = vi.fn();
    vi.stubGlobal('location', { pathname: SURVEY_ADDRESS, search: '', origin: 'https://duncit.com', reload });
    fakeApi(null, { PublicExternalSurvey: () => ({}) });
    await open();
    expect(textOf('#surveyScreen h1')).toBe('We could not load the survey');
    expect(errors).toHaveBeenCalledWith('survey page', expect.objectContaining({ message: 'The API answered 200' }));
    expect(document.activeElement).toBe(buttonWith('Try again'));
    buttonWith('Try again').click();
    expect(reload).toHaveBeenCalledOnce();
  });

  it('fails the same safe way when the markup lacks a part the page needs', async () => {
    fakeApi(oneQuestion());
    $('[data-survey-progress]').remove();
    await open();
    expect(textOf('#surveyScreen h1')).toBe('We could not load the survey');
    expect(errors).toHaveBeenCalledWith('survey page', expect.objectContaining({ message: 'survey page is missing [data-survey-progress]' }));
  });

  it('logs a step that breaks on missing markup instead of leaving an unhandled failure', async () => {
    const api = fakeApi(oneQuestion({ mode: 'AUTH' }));
    remember({ session: SESSION, answers: { q1: { value: 'hello' } }, step: 2, submitted: { email: 'asha@example.com', needsCode: true } });
    await open();
    $('[data-survey-code-verify] [data-label]').remove();
    $<HTMLInputElement>('input[name="code"]').value = '123456';
    $<HTMLFormElement>('#surveyCode').requestSubmit();
    await settle();
    expect(errors).toHaveBeenCalledWith('survey verify', expect.objectContaining({ message: 'survey page is missing [data-label]' }));
    expect(api.of('VerifyExternalSurveyEmail')).toEqual([]);
  });
});

describe('a tab that remembers the survey', () => {
  const twoQuestions = survey({
    questions: [question('q1', 'SINGLE_CHOICE', { required: true, title: 'Pick one', options: options('a', 'b') }), question('q2', 'SHORT_TEXT', { title: 'Say more' })],
  });

  it('carries on at the remembered screen, and counts no second view', async () => {
    const api = fakeApi(twoQuestions);
    sessionStorage.setItem(VIEWED_KEY, '1');
    remember({ answers: { q1: { value: 'b' } }, step: 2 });
    await open();
    expect(buttonWith('Carry on where you left off')).toBeTruthy();
    buttonWith('Carry on').click();
    await settle();
    expect(textOf('#surveyScreen h2')).toBe('Say more');
    expect(api.ops()).toEqual(['PublicExternalSurvey']);
  });

  it('starts from the welcome when only a screen is remembered, or one the survey no longer has', async () => {
    fakeApi(twoQuestions);
    remember({ step: 9 });
    await open();
    expect(buttonWith('Start')).toBeTruthy();
  });

  it('opens on the code screen when answers went in and the code is still owed', async () => {
    const api = fakeApi(oneQuestion({ mode: 'AUTH' }));
    remember({ session: SESSION, answers: { q1: { value: 'hello' } }, step: 2, submitted: { email: 'asha@example.com', needsCode: true } });
    await open();
    expect($('#surveyCode').hidden).toBe(false);
    expect(textOf('[data-survey-code-text]')).toBe('We sent a 6-digit code to asha@example.com.');
    expect(textOf('[data-survey-code-note]')).toBe('');
    expect($<HTMLButtonElement>('[data-survey-code-resend]').disabled).toBe(false);
    expect(api.ops()).toEqual(['PublicExternalSurvey']);

    $<HTMLInputElement>('input[name="code"]').value = '654321';
    $<HTMLFormElement>('#surveyCode').requestSubmit();
    await settle();
    expect(api.of('VerifyExternalSurveyEmail')).toEqual([{ input: { ...SESSION, code: '654321' } }]);
    expect($('#surveyThanks').hidden).toBe(false);
  });

  it('opens on the code screen without an address when none was remembered', async () => {
    fakeApi(oneQuestion({ mode: 'AUTH' }));
    remember({ session: SESSION, step: 2, submitted: { email: null, needsCode: true } });
    await open();
    expect(textOf('[data-survey-code-text]')).toBe('We sent a 6-digit code to .');
  });

  it('cannot owe a code without the response it is for: the survey starts over', async () => {
    fakeApi(oneQuestion({ mode: 'AUTH' }));
    remember({ step: 2, submitted: { email: 'asha@example.com', needsCode: true } });
    await open();
    expect($('#surveyCode').hidden).toBe(true);
    expect(buttonWith('Start')).toBeTruthy();
  });

  it('works on in memory when the browser refuses the tab storage', async () => {
    const own = Object.getOwnPropertyDescriptor(globalThis, 'sessionStorage');
    Object.defineProperty(globalThis, 'sessionStorage', {
      configurable: true,
      get: () => {
        throw new DOMException('Storage is disabled', 'SecurityError');
      },
    });
    try {
      const api = fakeApi(oneQuestion());
      await answerAndFinish();
      await submitFinish();
      expect(api.ops()).toEqual(['PublicExternalSurvey', 'RecordExternalSurveyView', 'StartExternalSurvey', 'SubmitExternalSurvey']);
      expect($('#surveyThanks').hidden).toBe(false);
    } finally {
      if (own) Object.defineProperty(globalThis, 'sessionStorage', own);
    }
  });

  it('carries on when the view cannot be counted', async () => {
    fakeApi(oneQuestion(), { RecordExternalSurveyView: () => refused('TOO_MANY_REQUESTS', 'Slow down') });
    await open();
    expect(warnings).toHaveBeenCalledWith('survey view not counted', expect.objectContaining({ message: 'Slow down' }));
    expect(buttonWith('Start')).toBeTruthy();
  });
});

describe('saving as the visitor goes', () => {
  const typeAndRest = async (value: string): Promise<void> => {
    typeInto($<HTMLInputElement>('#surveyScreen input'), value);
    await vi.advanceTimersByTimeAsync(800);
    await settle();
  };

  const onQuestion = async (): Promise<void> => {
    await open();
    press('Enter', {}, document.body);
    await settle();
  };

  it('saves once typing rests, not on every key', async () => {
    const api = fakeApi(oneQuestion());
    await onQuestion();
    typeInto($<HTMLInputElement>('#surveyScreen input'), 'h');
    await vi.advanceTimersByTimeAsync(500);
    await typeAndRest('hello');
    expect(api.of('SaveExternalSurveyProgress')).toEqual([{ input: { ...SESSION, answers: [{ qid: 'q1', value: 'hello' }] } }]);
  });

  it('shows the closed screen when the survey closes mid-way', async () => {
    fakeApi(oneQuestion(), { SaveExternalSurveyProgress: () => refused('FORBIDDEN', 'Closed') });
    await onQuestion();
    await typeAndRest('hello');
    expect(textOf('#surveyScreen h1')).toBe('This survey is closed');
    expect($('[data-survey-progress]').hidden).toBe(true);
  });

  it.each(['NOT_FOUND', 'CONFLICT'])('starts a new response when the API answers %s for the old one', async (code) => {
    const api = fakeApi(oneQuestion(), { SaveExternalSurveyProgress: () => refused(code) });
    await onQuestion();
    await typeAndRest('hello');
    expect(resume()?.session).toBeNull();
    expect(warnings).toHaveBeenCalledWith('survey answers not saved yet', expect.objectContaining({ code }));
    api.handlers.SaveExternalSurveyProgress = () => ok({ saveExternalSurveyProgress: { progress: 100, answered_count: 1 } });
    await typeAndRest('hello again');
    expect(api.of('StartExternalSurvey')).toHaveLength(2);
    expect(resume()?.session).toEqual(SESSION);
  });

  it('keeps the response through any other failed save', async () => {
    fakeApi(oneQuestion(), { SaveExternalSurveyProgress: () => refused('INTERNAL_SERVER_ERROR', 'Try later') });
    await onQuestion();
    await typeAndRest('hello');
    expect(resume()?.session).toEqual(SESSION);
    expect(warnings).toHaveBeenCalledWith('survey answers not saved yet', expect.objectContaining({ message: 'Try later' }));
    expect(textOf('#surveyScreen h2')).toBe('Say anything');
  });

  it('starts one response however many steps ask for it at once', async () => {
    const started = deferred<ReturnType<typeof ok>>();
    const api = fakeApi(oneQuestion(), { StartExternalSurvey: () => started.promise });
    await onQuestion();
    await typeAndRest('hello');
    press('Enter', {}, $('#surveyScreen input'));
    await settle();
    await submitFinish();
    started.resolve(ok({ startExternalSurvey: SESSION }));
    await settle();
    expect(api.of('StartExternalSurvey')).toHaveLength(1);
    expect(api.of('SaveExternalSurveyProgress')[0]).toMatchObject({ input: SESSION });
    expect(api.of('SubmitExternalSurvey')[0]).toMatchObject({ input: SESSION });
  });

  it('hides the bar on a survey that does not show progress', async () => {
    fakeApi(oneQuestion({ show_progress: false }));
    await onQuestion();
    expect(textOf('#surveyScreen h2')).toBe('Say anything');
    expect($('[data-survey-progress]').hidden).toBe(true);
  });
});

describe('a submit the API refuses', () => {
  const choice = survey({
    questions: [question('q1', 'SINGLE_CHOICE', { required: true, title: 'Pick one', options: options('a', 'b') }), question('q2', 'SHORT_TEXT', { title: 'Say more' })],
  });

  it('lets the captcha explain a wrong code, with no line of its own', async () => {
    fakeApi(oneQuestion(), { SubmitExternalSurvey: () => refused('CAPTCHA_WRONG', 'Wrong code') });
    await answerAndFinish();
    await submitFinish();
    expect(vi.mocked(showCaptchaFailure)).toHaveBeenCalledWith($('#surveyFinish'), [{ message: 'Wrong code', extensions: { code: 'CAPTCHA_WRONG' } }]);
    expect(textOf('[data-survey-finish-error]')).toBe('');
    expect($('#surveyFinish').hidden).toBe(false);
  });

  it('puts an email refusal under the email field', async () => {
    fakeApi(oneQuestion({ mode: 'AUTH' }), { SubmitExternalSurvey: () => refused('BAD_USER_INPUT', 'Bad email', { email: 'Blocked domain' }) });
    await answerAndFinish();
    $<HTMLInputElement>('input[name="email"]').value = 'asha@example.com';
    await submitFinish();
    expect(textOf('[data-survey-email-error]')).toBe('Enter a valid email address.');
    expect(textOf('[data-survey-finish-error]')).toBe('');
  });

  it('takes the visitor to the question the API refused, its words shown there until the answer changes', async () => {
    const api = fakeApi(choice);
    remember({ answers: { q1: { value: 'a' } }, step: 3 });
    await open();
    buttonWith('Carry on').click();
    await settle();
    api.handlers.SubmitExternalSurvey = () => refused('BAD_USER_INPUT', 'Some answers need a fix', { q1: 'That option was removed' });
    await submitFinish();
    expect(textOf('#surveyScreen h2')).toBe('Pick one');
    expect(textOf('#q-q1-error')).toBe('That option was removed');

    press('b');
    expect(textOf('#q-q1-error')).toBe('');
    await vi.advanceTimersByTimeAsync(420);
    await settle();
    buttonWith('Back').click();
    await settle();
    expect(textOf('#q-q1-error')).toBe('');
  });

  it('checks the answers again before sending: an option the survey dropped sends the visitor back to it', async () => {
    const api = fakeApi(choice);
    remember({ answers: { q1: { value: 'gone' } }, step: 3 });
    await open();
    buttonWith('Carry on').click();
    await settle();
    expect($('#surveyFinish').hidden).toBe(false);
    await submitFinish();
    expect(textOf('#surveyScreen h2')).toBe('Pick one');
    expect(textOf('#q-q1-error')).toBe('Pick from the options shown.');
    expect(api.of('SubmitExternalSurvey')).toEqual([]);
  });

  it('shows the closed screen when the survey closed before the submit', async () => {
    fakeApi(oneQuestion(), { SubmitExternalSurvey: () => refused('FORBIDDEN', 'Closed') });
    await answerAndFinish();
    await submitFinish();
    expect($('#surveyScreen').hidden).toBe(false);
    expect(textOf('#surveyScreen h1')).toBe('This survey is closed');
  });

  it('starts a new response after the API lost the old one', async () => {
    const api = fakeApi(oneQuestion(), { SubmitExternalSurvey: () => refused('NOT_FOUND', 'No such response') });
    await answerAndFinish();
    await submitFinish();
    expect(textOf('[data-survey-finish-error]')).toBe('Something went wrong. Please try again.');
    expect(resume()?.session).toBeNull();
    api.handlers.SubmitExternalSurvey = () => ok({ submitExternalSurvey: { status: 'SUBMITTED', needs_verification: false, email: null, otp: null } });
    await submitFinish();
    expect(api.of('StartExternalSurvey')).toHaveLength(2);
    expect($('#surveyThanks').hidden).toBe(false);
  });

  it("shows the API's own words for any other refusal", async () => {
    fakeApi(oneQuestion(), { SubmitExternalSurvey: () => refused('TOO_MANY_REQUESTS', 'Too many tries, wait a minute') });
    await answerAndFinish();
    await submitFinish();
    expect(textOf('[data-survey-finish-error]')).toBe('Too many tries, wait a minute');
  });

  it('says something went wrong when the network fails', async () => {
    fakeApi(oneQuestion(), {
      SubmitExternalSurvey: () => {
        throw new TypeError('Failed to fetch');
      },
    });
    await answerAndFinish();
    await submitFinish();
    expect(textOf('[data-survey-finish-error]')).toBe('Something went wrong. Please try again.');
    expect(errors).toHaveBeenCalledWith('survey submit failed', expect.any(TypeError));
    expect($<HTMLButtonElement>('[data-survey-finish-submit]').disabled).toBe(false);
  });
});

describe('the code step going wrong', () => {
  const owed = async (overrides: Parameters<typeof fakeApi>[1]): Promise<void> => {
    fakeApi(oneQuestion({ mode: 'AUTH' }), overrides);
    remember({ session: SESSION, answers: { q1: { value: 'hello' } }, step: 2, submitted: { email: 'asha@example.com', needsCode: true } });
    await open();
  };
  const verify = async (code: string): Promise<void> => {
    $<HTMLInputElement>('input[name="code"]').value = code;
    $<HTMLFormElement>('#surveyCode').requestSubmit();
    await settle();
  };

  it("shows the API's words when a new code is refused", async () => {
    await owed({ ResendExternalSurveyCode: () => refused('TOO_MANY_REQUESTS', 'Wait before asking again') });
    $<HTMLButtonElement>('[data-survey-code-resend]').click();
    await settle();
    expect(textOf('[data-survey-code-error]')).toBe('Wait before asking again');
  });

  it('says something went wrong when a new code cannot be asked for', async () => {
    await owed({
      ResendExternalSurveyCode: () => {
        throw new TypeError('Failed to fetch');
      },
    });
    $<HTMLButtonElement>('[data-survey-code-resend]').click();
    await settle();
    expect(textOf('[data-survey-code-error]')).toBe('Something went wrong. Please try again.');
  });

  it('notes an unsent new code without saying it is on its way', async () => {
    await owed({ ResendExternalSurveyCode: () => ok({ resendExternalSurveyCode: { sent: false, expires_at: null, resend_after_seconds: 60, expires_in_minutes: 0, test_code: null, error: 'smtp' } }) });
    $<HTMLButtonElement>('[data-survey-code-resend]').click();
    await settle();
    expect(textOf('[data-survey-code-note]')).toBe('We could not send the code just now. Try sending a new one.');
    expect($<HTMLButtonElement>('[data-survey-code-resend]').textContent).toBe('Resend in 1:00');
    expect(textOf('[data-survey-code-expiry]')).toBe('');
  });

  it('counts a new code down until it no longer works', async () => {
    await owed({ ResendExternalSurveyCode: () => ok({ resendExternalSurveyCode: { sent: true, expires_at: new Date(Date.now() + 300_000).toISOString(), resend_after_seconds: 30, expires_in_minutes: 5, test_code: null, error: null } }) });
    $<HTMLButtonElement>('[data-survey-code-resend]').click();
    await settle();
    expect(textOf('[data-survey-code-expiry]')).toBe('Code expires in 5:00');
    await vi.advanceTimersByTimeAsync(300_000);
    expect(textOf('[data-survey-code-expiry]')).toBe('This code has expired. Ask for a new one.');
  });


  it("shows the API's words when the code check is refused, and keeps the code screen", async () => {
    await owed({ VerifyExternalSurveyEmail: () => refused('BAD_USER_INPUT', 'That code has expired') });
    await verify('123456');
    expect(textOf('[data-survey-code-error]')).toBe('That code has expired');
    expect($('#surveyCode').hidden).toBe(false);
  });

  it('says something went wrong when the code cannot be checked', async () => {
    await owed({
      VerifyExternalSurveyEmail: () => {
        throw new TypeError('Failed to fetch');
      },
    });
    await verify('123456');
    expect(textOf('[data-survey-code-error]')).toBe('Something went wrong. Please try again.');
    expect($<HTMLButtonElement>('[data-survey-code-verify]').disabled).toBe(false);
  });
});

describe('the keyboard', () => {
  const picks = survey({
    questions: [
      question('q1', 'SINGLE_CHOICE', { required: true, title: 'Pick one', options: options('a', 'b') }),
      question('q2', 'DROPDOWN', { title: 'Pick a city', options: options('x', 'y') }),
    ],
  });

  it('answers only plain keys meant for the screen', async () => {
    fakeApi(picks);
    await open();
    expect(press('a', {}, document.body).defaultPrevented).toBe(false);
    press('Enter', {}, document.body);
    await settle();
    const first = $<HTMLInputElement>('input[value="a"]');

    expect(press('a', { altKey: true }).defaultPrevented).toBe(false);
    expect(press('a', { ctrlKey: true }).defaultPrevented).toBe(false);
    expect(press('a', { metaKey: true }).defaultPrevented).toBe(false);
    expect(press('z').defaultPrevented).toBe(false);
    expect(first.checked).toBe(false);

    // Enter on a button or a link is theirs: nothing moves.
    expect(press('Enter', {}, buttonWith('Back')).defaultPrevented).toBe(false);
    expect(press('Enter', {}, $('[data-survey-logo]')).defaultPrevented).toBe(false);
    await settle();
    expect(textOf('#surveyScreen h2')).toBe('Pick one');

    press('a');
    await vi.advanceTimersByTimeAsync(420);
    await settle();
    const select = $<HTMLSelectElement>('#surveyScreen select');
    expect(press('x', {}, select).defaultPrevented).toBe(false);
    expect(select.value).toBe('');
    select.value = 'y';
    select.dispatchEvent(new Event('change'));
    press('Enter', {}, select);
    await settle();
    expect($('#surveyFinish').hidden).toBe(false);

    // On the finish card the screen keys rest: Enter belongs to the form.
    expect(press('Enter', {}, document.body).defaultPrevented).toBe(false);
  });

  it('goes back from a section card with its Back button', async () => {
    fakeApi(survey({ questions: [question('q1', 'YES_NO', { title: 'Open on Sundays?' }), question('s1', 'SECTION', { title: 'Your team' })] }));
    await open();
    press('Enter', {}, document.body);
    await settle();
    press('Enter', {}, document.body);
    await settle();
    expect(textOf('#surveyScreen h2')).toBe('Your team');
    expect(document.activeElement).toBe(buttonWith('Next'));
    buttonWith('Back').click();
    await settle();
    expect(textOf('#surveyScreen h2')).toBe('Open on Sundays?');
  });
});

describe('a visitor who asked for less motion', () => {
  it('gets every screen at once, with nothing animated', async () => {
    preferReducedMotion();
    fakeApi(survey({ questions: [question('q1', 'SINGLE_CHOICE', { required: true, title: 'Pick one', options: options('a', 'b') })] }));
    await open();
    press('Enter', {}, document.body);
    await settle();
    buttonWith('Next').click();
    await settle();
    expect(textOf('#q-q1-error')).toBe('Please answer this question.');
    press('b');
    await vi.advanceTimersByTimeAsync(420);
    await settle();
    await submitFinish();
    expect($('#surveyThanks').hidden).toBe(false);
    expect($('[data-survey-check-path]').style.strokeDasharray).toBe('');
    expect(vi.mocked(animate)).not.toHaveBeenCalled();
  });
});
