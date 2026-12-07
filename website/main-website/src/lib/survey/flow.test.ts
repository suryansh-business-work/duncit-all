import { describe, expect, it } from 'vitest';
import { clampStep, closedState, firstStepOf, safeCta, stepProblem, surveySteps } from './flow';
import { question, survey } from './__tests__/fixtures';

describe('the screens of a survey', () => {
  const steps = surveySteps(survey({ questions: [question('intro', 'SECTION'), question('a', 'SHORT_TEXT'), question('b', 'YES_NO', { required: true })] }));

  it('open with a welcome, give each question and section a screen, and close with the finish', () => {
    expect(steps.map((step) => step.kind)).toEqual(['welcome', 'section', 'question', 'question', 'finish']);
  });

  it('number the questions without counting sections', () => {
    expect(steps.flatMap((step) => (step.kind === 'question' ? [[step.question.qid, step.number, step.total]] : []))).toEqual([
      ['a', 1, 2],
      ['b', 2, 2],
    ]);
  });

  it('start a remembered step that no longer exists again from the welcome', () => {
    expect([clampStep(steps, 3), clampStep(steps, 5), clampStep(steps, -1)]).toEqual([3, 0, 0]);
  });

  it('stop the visitor on a question that needs a fix, and nowhere else', () => {
    expect(stepProblem(steps[3], {})).toBe('required');
    expect(stepProblem(steps[3], { b: { value: 'YES' } })).toBeNull();
    expect(stepProblem(steps[1], {})).toBeNull();
    expect(stepProblem(steps[0], {})).toBeNull();
  });

  it('find the first screen of the questions the API refused', () => {
    expect(firstStepOf(steps, ['b', 'a'])).toBe(2);
    expect(firstStepOf(steps, ['intro', 'email'])).toBe(-1);
  });
});

describe('a survey that takes no answers', () => {
  it('says why, and calls an unknown reason closed', () => {
    expect(closedState({ accepting: true, closed_reason: null })).toBeNull();
    expect(closedState({ accepting: false, closed_reason: 'EXPIRED' })).toBe('EXPIRED');
    expect(closedState({ accepting: false, closed_reason: 'FULL' })).toBe('FULL');
    expect(closedState({ accepting: false, closed_reason: 'CLOSED' })).toBe('CLOSED');
    expect(closedState({ accepting: false, closed_reason: null })).toBe('CLOSED');
  });
});

describe('the thank-you button', () => {
  it('needs both a label and a web address', () => {
    expect(safeCta({ cta_label: ' Book a call ', cta_url: ' https://duncit.com/book ' })).toEqual({ label: 'Book a call', url: 'https://duncit.com/book' });
    expect(safeCta({ cta_label: 'Go', cta_url: 'http://example.com' })).toEqual({ label: 'Go', url: 'http://example.com' });
    expect(safeCta({ cta_label: null, cta_url: 'https://duncit.com' })).toBeNull();
    expect(safeCta({ cta_label: 'Go', cta_url: null })).toBeNull();
  });

  it('is never a script or a broken address', () => {
    expect(safeCta({ cta_label: 'Go', cta_url: 'javascript:alert(1)' })).toBeNull();
    expect(safeCta({ cta_label: 'Go', cta_url: 'not a url' })).toBeNull();
  });
});
