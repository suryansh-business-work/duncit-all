import { ANSWER_MAX_CHARS, FOLLOW_UP_CHARS, MAX_FOLLOW_UPS, SNIPPET_CHARS } from '../../learningAsk.constants';
import { parseReply, sourcesOf, toSource, type ParsedReply } from '../../learningAsk.answer';
import type { Excerpt } from '../../learningAsk.retrieve';

/** What the model said, read back strictly: only an answer the excerpts can back up reaches the person. */

const reply = (body: unknown): string => JSON.stringify(body);

const refused = (run: () => unknown) => {
  try {
    run();
  } catch (error) {
    return error as { extensions?: { code?: string } };
  }
  throw new Error('expected a refusal');
};

describe('parseReply', () => {
  it('reads the answer, the excerpts it relied on, whether they covered the question and the follow-ups', () => {
    const parsed = parseReply(reply({ answer: '  Open the CRM and click Add Lead.  ', covered: true, used: [2, 1], follow_ups: ['How do I edit it?'] }), 3);
    expect(parsed).toEqual({ answer: 'Open the CRM and click Add Lead.', covered: true, used: [2, 1], follow_ups: ['How do I edit it?'] });
  });

  it('keeps only whole excerpt numbers the model was given, each once', () => {
    const parsed = parseReply(reply({ answer: 'ok', used: [1, 1, 2, 4, 0, -1, 1.5, '2', null] }), 3);
    expect(parsed.used).toEqual([1, 2]);
  });

  it('tidies the follow-ups: one line each, no blanks, no repeats, no non-text, only the first few', () => {
    const parsed = parseReply(
      reply({ answer: 'ok', follow_ups: ['What next?', '  What   next?  ', '', 5, null, 'Second', 'Third', 'Fourth', 'x'.repeat(FOLLOW_UP_CHARS + 50)] }),
      1
    );
    expect(parsed.follow_ups).toEqual(['What next?', 'Second', 'Third']);
    expect(parsed.follow_ups).toHaveLength(MAX_FOLLOW_UPS);
    expect(parseReply(reply({ answer: 'ok', follow_ups: ['x'.repeat(FOLLOW_UP_CHARS + 50)] }), 1).follow_ups[0]).toHaveLength(FOLLOW_UP_CHARS);
    expect(parseReply(reply({ answer: 'ok', follow_ups: 'not a list' }), 1).follow_ups).toEqual([]);
  });

  it('cuts an answer to the longest it keeps', () => {
    expect(parseReply(reply({ answer: 'a'.repeat(ANSWER_MAX_CHARS + 500) }), 1).answer).toHaveLength(ANSWER_MAX_CHARS);
  });

  it('removes every link, so a model never sends the person off the page', () => {
    const { answer } = parseReply(reply({ answer: 'See [the docs](https://evil.test/x) and https://evil.test/y then continue.' }), 1);
    expect(answer).not.toContain('evil.test');
    expect(answer).toContain('the docs');
    expect(answer).toContain('then continue.');
  });

  it.each([
    ['not json', 'this is not json'],
    ['an empty reply', ''],
    ['a list', '[]'],
    ['null', 'null'],
    ['no answer', JSON.stringify({ covered: true })],
    ['a blank answer', JSON.stringify({ answer: '   ' })],
    ['an answer that is not text', JSON.stringify({ answer: 5 })],
    ['an answer that is only a link', JSON.stringify({ answer: 'https://evil.test/x' })],
  ])('refuses %s as an answer', (_name, content) => {
    expect(refused(() => parseReply(content, 3)).extensions?.code).toBe('AI_INVALID_JSON');
  });

  describe('whether the excerpts covered the question', () => {
    const covered = (body: Record<string, unknown>, available: number) => parseReply(reply({ answer: 'ok', ...body }), available).covered;

    it('is never true when no excerpt matched, whatever the model claims', () => {
      expect(covered({ covered: true, used: [1] }, 0)).toBe(false);
    });

    it('is false when the model says it was not covered, even if it cited something', () => {
      expect(covered({ covered: false, used: [1] }, 2)).toBe(false);
    });

    it('is true when the model says so, or cites an excerpt', () => {
      expect(covered({ covered: true }, 2)).toBe(true);
      expect(covered({ used: [1] }, 2)).toBe(true);
    });

    it('is false when the model neither says so nor cites anything', () => {
      expect(covered({}, 2)).toBe(false);
      expect(covered({ covered: 'true' }, 2)).toBe(false);
    });
  });
});

const excerptOf = (number: number): Excerpt => ({
  candidate: {
    video: { key: `v${number}`, portal: 'crm', playlist: 'Basics', rows: [] },
    row: { id: `r${number}`, language: 'en', title: `Video ${number}`, windows: {} },
    windows: [],
    level: number === 2 ? 'completed' : null,
  },
  window: { start_sec: number * 10, text: `window ${number}` },
  score: 1,
  text: `window ${number}`,
});

describe('sourcesOf', () => {
  const excerpts = [excerptOf(1), excerptOf(2), excerptOf(3)];
  const parsed = (over: Partial<ParsedReply>): ParsedReply => ({ answer: 'ok', covered: true, used: [], follow_ups: [], ...over });

  it('cites nothing for a reply that covers nothing', () => {
    expect(sourcesOf(parsed({ covered: false, used: [1, 2] }), excerpts)).toEqual([]);
  });

  it('cites the excerpts the answer names, in the order it names them', () => {
    expect(sourcesOf(parsed({ used: [3, 1] }), excerpts)).toEqual([
      { excerpt: excerpts[2], number: 3 },
      { excerpt: excerpts[0], number: 1 },
    ]);
  });

  it('cites the best two when the answer names none', () => {
    expect(sourcesOf(parsed({}), excerpts).map((source) => source.number)).toEqual([1, 2]);
    expect(sourcesOf(parsed({}), [excerpts[0]]).map((source) => source.number)).toEqual([1]);
  });
});

describe('toSource', () => {
  it('turns a cited excerpt into the chip the screen shows', () => {
    expect(toSource(excerptOf(2))).toEqual({ tutorial_id: 'r2', title: 'Video 2', portal: 'crm', start_sec: 20, snippet: 'window 2', watched: true });
    expect(toSource(excerptOf(1)).watched).toBe(false);
  });

  it('cuts a long excerpt to a snippet that fits the chip', () => {
    const long = { ...excerptOf(1), text: 'word '.repeat(100).trim() };
    const { snippet } = toSource(long);
    expect(snippet.length).toBeLessThanOrEqual(SNIPPET_CHARS + 1);
    expect(snippet.endsWith('…')).toBe(true);
  });
});
