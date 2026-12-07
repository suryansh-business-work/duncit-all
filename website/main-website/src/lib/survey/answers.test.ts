import { describe, expect, it } from 'vitest';
import {
  SURVEY_TEXT_LIMITS,
  answerProblem,
  answerableQuestions,
  estimatedMinutes,
  isBlank,
  isEmailAddress,
  numberBounds,
  progressOf,
  surveyProblems,
  toAnswerInputs,
} from './answers';
import { options, question } from './__tests__/fixtures';

describe('a blank answer', () => {
  it('is no text for one-answer questions and no pick for several-answer ones', () => {
    expect(isBlank(question('a', 'SHORT_TEXT'), undefined)).toBe(true);
    expect(isBlank(question('a', 'SHORT_TEXT'), { value: '   ' })).toBe(true);
    expect(isBlank(question('a', 'SHORT_TEXT'), { value: ' x ' })).toBe(false);
    expect(isBlank(question('m', 'MULTI_CHOICE'), { values: ['', '  '] })).toBe(true);
    expect(isBlank(question('m', 'MULTI_CHOICE'), {})).toBe(true);
    expect(isBlank(question('m', 'MULTI_CHOICE'), { values: ['o1'] })).toBe(false);
  });

  it('is refused only when the question is required', () => {
    expect(answerProblem(question('a', 'SHORT_TEXT'), undefined)).toBeNull();
    expect(answerProblem(question('a', 'SHORT_TEXT', { required: true }), { value: '' })).toBe('required');
    expect(answerProblem(question('m', 'MULTI_CHOICE', { required: true, options: options('x') }), { values: [] })).toBe('required');
  });
});

describe('checking one answer the way the API does', () => {
  it('never refuses a section, which asks nothing', () => {
    expect(answerProblem(question('s', 'SECTION', { required: true }), undefined)).toBeNull();
  });

  it('takes only the options a choice question offers', () => {
    const single = question('c', 'SINGLE_CHOICE', { options: options('o1', 'o2') });
    expect(answerProblem(single, { value: 'o2' })).toBeNull();
    expect(answerProblem(single, { value: 'nope' })).toBe('pickOption');
    expect(answerProblem(question('d', 'DROPDOWN', { options: options('o1') }), { value: 'o1' })).toBeNull();
    expect(answerProblem(question('i', 'IMAGE_CHOICE', { options: options('o1') }), { value: 'o9' })).toBe('pickOption');
    const multi = question('m', 'MULTI_CHOICE', { options: options('o1', 'o2') });
    expect(answerProblem(multi, { values: ['o1', 'o2', 'o1'] })).toBeNull();
    expect(answerProblem(multi, { values: ['o1', 'o3'] })).toBe('pickOption');
  });

  it('takes yes or no for a yes/no question', () => {
    const q = question('y', 'YES_NO');
    expect([answerProblem(q, { value: 'YES' }), answerProblem(q, { value: 'NO' }), answerProblem(q, { value: 'maybe' })]).toEqual([null, null, 'yesNo']);
  });

  it('holds stars to the scale, whole numbers only', () => {
    const fiveStars = question('r', 'RATING');
    expect([answerProblem(fiveStars, { value: '1' }), answerProblem(fiveStars, { value: '5' })]).toEqual([null, null]);
    expect([answerProblem(fiveStars, { value: '0' }), answerProblem(fiveStars, { value: '6' })]).toEqual(['numberRange', 'numberRange']);
    expect(answerProblem(fiveStars, { value: '2.5' })).toBe('number');
    expect(answerProblem(question('r', 'RATING', { scale_max: 10 }), { value: '10' })).toBeNull();
  });

  it('holds a recommendation score to 0 through 10', () => {
    const nps = question('n', 'NPS');
    expect([answerProblem(nps, { value: '0' }), answerProblem(nps, { value: '10' }), answerProblem(nps, { value: '11' })]).toEqual([null, null, 'numberRange']);
  });

  it('holds a number to its bounds, fractions allowed, and refuses what is not a number', () => {
    const between = question('x', 'NUMBER', { min_value: 1, max_value: 9 });
    expect([answerProblem(between, { value: '1' }), answerProblem(between, { value: '8.5' }), answerProblem(between, { value: '9.01' })]).toEqual([null, null, 'numberRange']);
    expect(answerProblem(between, { value: 'twelve' })).toBe('number');
    expect(answerProblem(question('x', 'NUMBER'), { value: '-1e6' })).toBeNull();
  });

  it('checks the email, phone and date shapes', () => {
    expect(answerProblem(question('e', 'EMAIL'), { value: 'Riya@Example.com' })).toBeNull();
    expect(answerProblem(question('e', 'EMAIL'), { value: 'riya@example' })).toBe('email');
    expect(answerProblem(question('p', 'PHONE'), { value: '+919876543210' })).toBeNull();
    expect(answerProblem(question('p', 'PHONE'), { value: '98765' })).toBe('phone');
    expect(answerProblem(question('p', 'PHONE'), { value: '98765-43210' })).toBe('phone');
    expect(answerProblem(question('d', 'DATE'), { value: '2026-12-07' })).toBeNull();
    expect(answerProblem(question('d', 'DATE'), { value: '07/12/2026' })).toBe('date');
    expect(answerProblem(question('d', 'DATE'), { value: '2026-13-45' })).toBe('date');
  });

  it('caps short and long text at the lengths the API keeps', () => {
    expect(answerProblem(question('s', 'SHORT_TEXT'), { value: 'a'.repeat(SURVEY_TEXT_LIMITS.shortText) })).toBeNull();
    expect(answerProblem(question('s', 'SHORT_TEXT'), { value: 'a'.repeat(SURVEY_TEXT_LIMITS.shortText + 1) })).toBe('tooLong');
    expect(answerProblem(question('l', 'LONG_TEXT'), { value: 'a'.repeat(SURVEY_TEXT_LIMITS.shortText + 1) })).toBeNull();
    expect(answerProblem(question('l', 'LONG_TEXT'), { value: 'a'.repeat(SURVEY_TEXT_LIMITS.longText + 1) })).toBe('tooLong');
  });
});

describe('an email address', () => {
  it('is refused past the 254 characters a mailbox takes', () => {
    expect(isEmailAddress(`${'a'.repeat(240)}@example.com`)).toBe(true);
    expect(isEmailAddress(`${'a'.repeat(250)}@example.com`)).toBe(false);
  });
});

describe('the bounds of a number answer', () => {
  it('are the stars for a rating, 0 to 10 for a score, and the author’s own for a number', () => {
    expect(numberBounds(question('r', 'RATING', { scale_max: 7 }))).toEqual({ min: 1, max: 7, integer: true });
    expect(numberBounds(question('n', 'NPS'))).toEqual({ min: 0, max: 10, integer: true });
    expect(numberBounds(question('x', 'NUMBER', { min_value: 2 }))).toEqual({ min: 2, max: Number.POSITIVE_INFINITY, integer: false });
  });
});

describe('progress', () => {
  const questions = [question('s', 'SECTION'), question('a', 'SHORT_TEXT'), question('b', 'EMAIL'), question('c', 'MULTI_CHOICE', { options: options('o1') })];

  it('is the share of asked questions with a valid answer, sections not counted', () => {
    expect(answerableQuestions(questions).map((q) => q.qid)).toEqual(['a', 'b', 'c']);
    expect(progressOf(questions, {})).toBe(0);
    expect(progressOf(questions, { a: { value: 'hi' } })).toBe(33);
    expect(progressOf(questions, { a: { value: 'hi' }, b: { value: 'not-an-email' } })).toBe(33);
    expect(progressOf(questions, { a: { value: 'hi' }, b: { value: 'r@x.in' }, c: { values: ['o1'] } })).toBe(100);
  });

  it('is nothing for a survey with no questions', () => {
    expect(progressOf([question('s', 'SECTION')], {})).toBe(0);
  });
});

describe('before submit', () => {
  const questions = [question('a', 'SHORT_TEXT', { required: true }), question('b', 'EMAIL'), question('c', 'MULTI_CHOICE', { options: options('o1', 'o2') }), question('s', 'SECTION')];

  it('lists every problem by question', () => {
    expect(surveyProblems(questions, { b: { value: 'bad' } })).toEqual({ a: 'required', b: 'email' });
    expect(surveyProblems(questions, { a: { value: 'ok' } })).toEqual({});
  });

  it('sends only the given answers, trimmed, multi-picks as values', () => {
    expect(toAnswerInputs(questions, { a: { value: ' hi ' }, b: { value: '' }, c: { values: ['o2', 'o2', ' '] } })).toEqual([
      { qid: 'a', value: 'hi' },
      { qid: 'c', values: ['o2'] },
    ]);
  });
});

describe('how long a survey takes', () => {
  it('is a quarter minute a question, at least one minute', () => {
    expect(estimatedMinutes([])).toBe(1);
    expect(estimatedMinutes(Array.from({ length: 12 }, (_, i) => question(String(i), 'YES_NO')))).toBe(3);
  });
});
