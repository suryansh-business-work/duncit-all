import { describe, expect, it } from 'vitest';
import { SURVEY_PUBLIC_BUNDLE, flattenCatalogue } from '@duncit/i18n';
import { SURVEY_COPY_KEYS, optionIndexForKey, parseCopy, problemText, say, secondsUntil, shortcutLetter } from './copy';
import { question } from './__tests__/fixtures';

const fallback = flattenCatalogue(SURVEY_PUBLIC_BUNDLE);

describe('the survey page copy', () => {
  it('has a fallback sentence for every key the page reads', () => {
    const missing = SURVEY_COPY_KEYS.filter((key) => typeof fallback[`surveyPublic.${key}`] !== 'string');
    expect(missing).toEqual([]);
  });

  it('never names a placeholder {count}, which the build-time translator fills with nothing', () => {
    const eaten = SURVEY_COPY_KEYS.filter((key) => String(fallback[`surveyPublic.${key}`]).includes('{count}'));
    expect(eaten).toEqual([]);
  });

  it('fills placeholders, and shows the key when a sentence is missing', () => {
    expect(say({ 'progress.label': '{percent}% complete' }, 'progress.label', { percent: 40 })).toBe('40% complete');
    expect(say({}, 'nav.next')).toBe('nav.next');
  });

  it('reads only the known string keys out of data-copy', () => {
    expect(parseCopy(JSON.stringify({ 'nav.next': 'Next', 'nav.back': 3, stray: 'x' }))).toEqual({ 'nav.next': 'Next' });
  });

  it('survives a missing or broken attribute', () => {
    expect([parseCopy(undefined), parseCopy('{oops'), parseCopy('null'), parseCopy('"text"')]).toEqual([{}, {}, {}, {}]);
  });
});

describe('the sentence for an answer problem', () => {
  const copy = Object.fromEntries(SURVEY_COPY_KEYS.map((key) => [key, String(fallback[`surveyPublic.${key}`])]));

  it('names the bounds of a rating or a number', () => {
    expect(problemText(copy, 'numberRange', question('r', 'RATING', { scale_max: 7 }))).toBe('Pick a number from 1 to 7.');
    expect(problemText(copy, 'numberRange', question('n', 'NUMBER', { min_value: 2, max_value: 4 }))).toBe('Pick a number from 2 to 4.');
  });

  it('names the length limit of the kind of text', () => {
    expect(problemText(copy, 'tooLong', question('s', 'SHORT_TEXT'))).toBe('Keep it under 500 characters.');
    expect(problemText(copy, 'tooLong', question('l', 'LONG_TEXT'))).toBe('Keep it under 5000 characters.');
  });

  it('is the plain sentence when there is nothing to fill in', () => {
    expect(problemText(copy, 'required', question('a', 'SHORT_TEXT'))).toBe('Please answer this question.');
  });
});

describe('keyboard shortcuts', () => {
  it('letter the options from A', () => {
    expect([shortcutLetter(0), shortcutLetter(25), shortcutLetter(26)]).toEqual(['A', 'Z', '']);
  });

  it('turn a pressed letter into the option it names, either case', () => {
    expect([optionIndexForKey('a', 3), optionIndexForKey('C', 3)]).toEqual([0, 2]);
    expect([optionIndexForKey('d', 3), optionIndexForKey('1', 3), optionIndexForKey('Enter', 3), optionIndexForKey('', 3)]).toEqual([-1, -1, -1, -1]);
  });
});

describe('the resend countdown', () => {
  it('counts whole seconds up, and stops at zero', () => {
    expect([secondsUntil(10_000, 0), secondsUntil(10_000, 9_001), secondsUntil(10_000, 10_000), secondsUntil(10_000, 12_000)]).toEqual([10, 1, 0, 0]);
  });
});
