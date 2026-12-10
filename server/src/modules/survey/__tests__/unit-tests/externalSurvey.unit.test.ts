/**
 * External surveys, the pure parts: the builder's input rules, checking and
 * reading a visitor's answers, the public link, and the insight maths.
 */
jest.mock('@config/url-configs', () => ({ getUrlConfigs: jest.fn().mockResolvedValue({ websiteUrl: 'https://duncit.test/' }) }));

import { Types } from 'mongoose';
import { externalSurveyInputSchema, trackingInputSchema } from '../../external/externalSurvey.validator';
import { answerItems, answerText, normalizeAnswers } from '../../external/externalSurvey.answers';
import { answerableCount, surveyPath, surveyUrl, toResponsePub, toSurveyPub } from '../../external/externalSurvey.present';
import { npsOf, rate, since } from '../../external/externalSurvey.insights';
import type { ExternalQuestion, IExternalSurvey, IExternalSurveyResponse } from '../../external/externalSurvey.model';

const parse = (input: unknown) => externalSurveyInputSchema.safeParse(input);
const messages = (input: unknown) => {
  const result = parse(input);
  return result.success ? [] : result.error.issues.map((i) => i.message);
};

const base = { title: 'Venue feedback', audience: 'VENUE', mode: 'UNAUTH', questions: [] };
const choice = (type = 'SINGLE_CHOICE', options = [{ label: 'Yes' }, { label: 'No' }]) => ({ type, title: 'Pick one', options });

describe('externalSurveyInputSchema', () => {
  it('accepts a bare draft and fills every default', () => {
    const result = parse(base);
    expect(result.success).toBe(true);
    expect(result.data).toMatchObject({
      description: '',
      cover_image_url: null,
      thank_you_title: '',
      thank_you_message: '',
      cta_label: null,
      cta_url: null,
      show_progress: true,
      close_at: null,
      response_limit: null,
    });
  });

  it('mints question and option ids, and keeps only the fields each type uses', () => {
    const result = parse({
      ...base,
      questions: [
        { type: 'SECTION', title: 'About you', required: true },
        { type: 'RATING', title: 'Rate us', min_value: 1, max_value: 3, options: [{ label: 'x' }] },
        { type: 'NUMBER', title: 'Guests', min_value: 1, max_value: 50, scale_max: 7 },
        { ...choice(), qid: 'keep-me', options: [{ oid: 'o1', label: 'Yes' }, { label: 'No' }] },
      ],
    });
    expect(result.success).toBe(true);
    const [section, rating, number, single] = result.data!.questions;
    expect(section.required).toBe(false);
    expect(section.qid).toMatch(/^[a-f\d]{12}$/);
    expect(rating).toMatchObject({ scale_max: 5, min_value: null, max_value: null, options: [] });
    expect(number).toMatchObject({ min_value: 1, max_value: 50, scale_max: null });
    const open = parse({ ...base, questions: [{ type: 'NUMBER', title: 'Any number' }] }).data?.questions[0];
    expect(open).toMatchObject({ min_value: null, max_value: null, options: [] });
    expect(single.qid).toBe('keep-me');
    expect(single.options[0].oid).toBe('o1');
    expect(single.options[1].oid).toMatch(/^[a-f\d]{12}$/);
  });

  it('refuses a missing title, audience and mode with readable messages', () => {
    expect(messages({ title: ' ', audience: 'PET', mode: 'X', questions: [] })).toEqual(
      expect.arrayContaining(['Title is required', 'Pick who this survey is for', 'Pick how people take this survey'])
    );
  });

  it('asks choice questions for two distinct options and image choices for a picture each', () => {
    expect(messages({ ...base, questions: [choice('DROPDOWN', [{ label: 'Only' }])] })).toContain('“Pick one” needs at least two options');
    expect(messages({ ...base, questions: [choice('MULTI_CHOICE', [{ label: 'Same' }, { label: 'same' }])] })).toContain('“Pick one” has the same option twice');
    expect(messages({ ...base, questions: [choice('IMAGE_CHOICE', [{ label: 'A', image_url: 'https://img.test/a.png' }, { label: 'B' }])] })).toContain(
      'Every option of “Pick one” needs a picture'
    );
  });

  it('refuses a number range that runs backwards and a rating scale out of bounds', () => {
    expect(messages({ ...base, questions: [{ type: 'NUMBER', title: 'Age', min_value: 9, max_value: 1 }] })).toContain(
      '“Age”: the smallest number is bigger than the largest'
    );
    expect(messages({ ...base, questions: [{ type: 'RATING', title: 'R', scale_max: 11 }] })).toContain('A rating goes up to at most 10');
    expect(messages({ ...base, questions: [{ type: 'RATING', title: 'R', scale_max: 2 }] })).toContain('A rating goes up to at least 3');
  });

  it('accepts http(s) links only, treating a blank one as no link', () => {
    expect(parse({ ...base, cover_image_url: '  ' }).data?.cover_image_url).toBeNull();
    expect(messages({ ...base, cover_image_url: 'javascript:alert(1)' })).toContain('Cover image must be a web address starting with http:// or https://');
    expect(messages({ ...base, cover_image_url: 'not a url' })).toContain('Cover image must be a web address starting with http:// or https://');
  });

  it('needs a button label and link together, and unique question ids', () => {
    expect(messages({ ...base, cta_label: 'Book now' })).toContain('A button needs both a label and a link');
    expect(parse({ ...base, cta_label: 'Book now', cta_url: 'https://duncit.com' }).success).toBe(true);
    expect(messages({ ...base, questions: [{ qid: 'a', type: 'SHORT_TEXT', title: 'One' }, { qid: 'a', type: 'SHORT_TEXT', title: 'Two' }] })).toContain(
      'Two questions share one id'
    );
  });

  it('turns the closing date into a Date and refuses one that is not a date', () => {
    expect(parse({ ...base, close_at: '2027-01-31T10:00:00.000Z' }).data?.close_at).toEqual(new Date('2027-01-31T10:00:00.000Z'));
    expect(messages({ ...base, close_at: 'soon' })).toContain('Closing date is not a valid date');
  });

  it('keeps the response limit a positive whole number', () => {
    expect(messages({ ...base, response_limit: 0 })).toContain('Response limit must be at least 1');
    expect(messages({ ...base, response_limit: 2.5 })).toContain('Response limit must be a whole number');
    expect(parse({ ...base, response_limit: 100 }).data?.response_limit).toBe(100);
  });
});

describe('trackingInputSchema', () => {
  it('reads a missing block as no tracking and trims blank values away', () => {
    expect(trackingInputSchema.parse(undefined)).toEqual({});
    expect(trackingInputSchema.parse({ utm_source: ' ', device: 'MOBILE', locale: 'en-IN' })).toMatchObject({ utm_source: null, device: 'MOBILE', locale: 'en-IN' });
  });

  it('takes the device class in any case, as the pages already open send it lower-cased', () => {
    expect(trackingInputSchema.parse({ device: 'desktop' })).toMatchObject({ device: 'DESKTOP' });
    expect(trackingInputSchema.parse({ device: 'Tablet' })).toMatchObject({ device: 'TABLET' });
    expect(trackingInputSchema.parse({ device: null })).toMatchObject({ device: null });
  });

  it('refuses an unknown device class', () => {
    expect(trackingInputSchema.safeParse({ device: 'fridge' }).success).toBe(false);
    expect(trackingInputSchema.safeParse({ device: 42 }).success).toBe(false);
    expect(trackingInputSchema.safeParse({ device: 'FRIDGE' }).success).toBe(false);
    expect(trackingInputSchema.parse({ utm_source: 'mail' })).toMatchObject({ utm_source: 'mail', device: null });
  });
});

const q = (over: Partial<ExternalQuestion>): ExternalQuestion =>
  ({ qid: 'q', type: 'SHORT_TEXT', title: 'Q', required: false, options: [], ...over }) as ExternalQuestion;

const QUESTIONS: ExternalQuestion[] = [
  q({ qid: 's', type: 'SECTION', title: 'Intro' }),
  q({ qid: 'name', type: 'SHORT_TEXT', title: 'Name', required: true }),
  q({ qid: 'pick', type: 'SINGLE_CHOICE', title: 'Pick', options: [{ oid: 'a', label: 'Apple' }, { oid: 'b', label: 'Banana' }] }),
  q({ qid: 'many', type: 'MULTI_CHOICE', title: 'Many', options: [{ oid: 'x', label: 'Ex' }, { oid: 'y', label: 'Why' }] }),
  q({ qid: 'yn', type: 'YES_NO', title: 'Yes or no' }),
  q({ qid: 'rate', type: 'RATING', title: 'Rate', scale_max: 5 }),
  q({ qid: 'nps', type: 'NPS', title: 'Recommend' }),
  q({ qid: 'num', type: 'NUMBER', title: 'Guests', min_value: 1, max_value: 10 }),
  q({ qid: 'mail', type: 'EMAIL', title: 'Email' }),
  q({ qid: 'tel', type: 'PHONE', title: 'Phone' }),
  q({ qid: 'day', type: 'DATE', title: 'Date' }),
  q({ qid: 'long', type: 'LONG_TEXT', title: 'Story' }),
];

describe('normalizeAnswers', () => {
  it('keeps valid answers, normalises them and counts progress over answerable questions only', () => {
    const n = normalizeAnswers(
      QUESTIONS,
      [
        { qid: 'name', value: ' Asha ', values: [] },
        { qid: 'pick', value: 'b', values: [] },
        { qid: 'many', value: null, values: ['x', 'y', 'x', ' '] },
        { qid: 'yn', value: 'YES', values: [] },
        { qid: 'rate', value: '4', values: [] },
        { qid: 'nps', value: '0', values: [] },
        { qid: 'num', value: '2.5', values: [] },
        { qid: 'mail', value: 'Asha@Example.COM', values: [] },
        { qid: 'tel', value: '+919876543210', values: [] },
        { qid: 'day', value: '2026-12-07', values: [] },
        { qid: 'long', value: 'A long story', values: [] },
        { qid: 'unknown', value: 'ignored', values: [] },
      ],
      true
    );
    expect(n.answered_count).toBe(11);
    expect(n.progress).toBe(100);
    expect(n.last_qid).toBe('long');
    expect(n.answers.find((a) => a.qid === 'name')?.value).toBe('Asha');
    expect(n.answers.find((a) => a.qid === 'many')?.values).toEqual(['x', 'y']);
    expect(n.answers.find((a) => a.qid === 'mail')?.value).toBe('asha@example.com');
    expect(n.answers.find((a) => a.qid === 'num')?.value).toBe('2.5');
  });

  it('drops invalid answers silently while autosaving', () => {
    const n = normalizeAnswers(
      QUESTIONS,
      [
        { qid: 'name', value: 'Asha', values: [] },
        { qid: 'mail', value: 'asha@', values: [] },
        { qid: 'rate', value: '9', values: [] },
      ],
      false
    );
    expect(n.answers.map((a) => a.qid)).toEqual(['name']);
    expect(n.progress).toBe(9);
  });

  it('refuses on submit with every problem keyed by question', () => {
    let thrown: { message?: string; extensions?: { code?: string; fields?: Record<string, string> } } | undefined;
    try {
      normalizeAnswers(
        QUESTIONS,
        [
          { qid: 'pick', value: 'zzz', values: [] },
          { qid: 'many', value: null, values: ['nope'] },
          { qid: 'yn', value: 'MAYBE', values: [] },
          { qid: 'rate', value: '1.5', values: [] },
          { qid: 'nps', value: '11', values: [] },
          { qid: 'num', value: 'abc', values: [] },
          { qid: 'mail', value: 'bad', values: [] },
          { qid: 'tel', value: '12', values: [] },
          { qid: 'day', value: '07/12/2026', values: [] },
          { qid: 'long', value: 'x'.repeat(5001), values: [] },
        ],
        true
      );
    } catch (error) {
      thrown = error as typeof thrown;
    }
    expect(thrown?.message).toBe('Some answers need a fix');
    expect(thrown?.extensions?.code).toBe('BAD_USER_INPUT');
    expect(thrown?.extensions?.fields).toEqual({
      name: 'This question is required',
      pick: 'Pick from the options shown',
      many: 'Pick from the options shown',
      yn: 'Pick yes or no',
      rate: 'Enter a valid number',
      nps: 'Pick a number from 0 to 10',
      num: 'Enter a valid number',
      mail: 'Enter a valid email address',
      tel: 'Enter a valid phone number',
      day: 'Enter a valid date',
      long: 'Keep it under 5000 characters',
    });
  });

  it('applies a number question’s own bounds and the default rating scale', () => {
    expect(() => normalizeAnswers([q({ qid: 'n', type: 'NUMBER', min_value: 1, max_value: 10 })], [{ qid: 'n', value: '11', values: [] }], true)).toThrow();
    const open = normalizeAnswers([q({ qid: 'n', type: 'NUMBER' })], [{ qid: 'n', value: '-99999', values: [] }], true);
    expect(open.answers[0].value).toBe('-99999');
    expect(() => normalizeAnswers([q({ qid: 'r', type: 'RATING', scale_max: null })], [{ qid: 'r', value: '6', values: [] }], true)).toThrow();
  });

  it('reads a survey with nothing to answer as 0% instead of dividing by zero', () => {
    expect(normalizeAnswers([q({ type: 'SECTION' })], [], true)).toEqual({ answers: [], answered_count: 0, progress: 0, last_qid: null });
  });

  it('reads a blank answer or an empty pick as no answer at all', () => {
    const n = normalizeAnswers(QUESTIONS, [{ qid: 'pick', value: '  ', values: [] }, { qid: 'many', value: 'x' }, { qid: 'name', value: 'Asha' }], false);
    expect(n.answers.map((x) => x.qid)).toEqual(['name']);
    expect(() => normalizeAnswers([q({ qid: 'r', required: true, type: 'MULTI_CHOICE', options: [{ oid: 'a', label: 'A' }] as never })], [{ qid: 'r', values: [] }], true)).toThrow();
    expect(answerText(QUESTIONS[3], { qid: 'many', value: null })).toBe('');
  });

  it('refuses a short answer over its limit', () => {
    expect(() => normalizeAnswers([q({ qid: 't' })], [{ qid: 't', value: 'x'.repeat(501), values: [] }], true)).toThrow('Some answers need a fix');
  });
});

describe('answerText / answerItems', () => {
  it('reads option ids back as labels and ratings out of their scale', () => {
    const [, , pick, many, , rating] = QUESTIONS;
    expect(answerText(pick, { qid: 'pick', value: 'a', values: [] })).toBe('Apple');
    expect(answerText(pick, { qid: 'pick', value: 'gone', values: [] })).toBe('gone');
    expect(answerText(many, { qid: 'many', value: null, values: ['x', 'y'] })).toBe('Ex, Why');
    expect(answerText(rating, { qid: 'rate', value: '4', values: [] })).toBe('4 / 5');
    expect(answerText(rating, { qid: 'rate', value: null, values: [] })).toBe('');
    expect(answerText(q({ type: 'RATING', scale_max: null }), { qid: 'q', value: '3', values: [] })).toBe('3 / 5');
    expect(answerText(pick, undefined)).toBe('');
  });

  it('lists every answerable question in order, blank when skipped', () => {
    const items = answerItems(QUESTIONS.slice(0, 3), [{ qid: 'pick', value: 'b', values: [] }]);
    expect(items).toEqual([
      { qid: 'name', title: 'Name', type: 'SHORT_TEXT', answer: '' },
      { qid: 'pick', title: 'Pick', type: 'SINGLE_CHOICE', answer: 'Banana' },
    ]);
  });
});

const survey = (over: Partial<IExternalSurvey> = {}): IExternalSurvey =>
  ({
    _id: new Types.ObjectId(),
    code: 'Ab3dEf7hJk',
    title: 'Venue feedback',
    audience: 'VENUE',
    mode: 'AUTH',
    status: 'PUBLISHED',
    questions: QUESTIONS.slice(0, 3),
    created_at: new Date('2026-12-01T00:00:00Z'),
    updated_at: new Date('2026-12-02T00:00:00Z'),
    ...over,
  }) as IExternalSurvey;

describe('presenting surveys and responses', () => {
  it('builds the public path per audience, falling back to everyone', async () => {
    expect(surveyPath('CLUB_ADMIN', 'abc')).toBe('/survey/for-club-admin/abc');
    expect(surveyPath('GENERAL', 'abc')).toBe('/survey/for-everyone/abc');
    expect(surveyPath('MARTIAN', 'abc')).toBe('/survey/for-everyone/abc');
    await expect(surveyUrl('HOST', 'abc')).resolves.toBe('https://duncit.test/survey/for-host/abc');
  });

  it('counts only answerable questions and fills every optional field', () => {
    const s = survey();
    expect(answerableCount(s)).toBe(2);
    const pub = toSurveyPub(s, 'https://x');
    expect(pub).toMatchObject({
      id: String(s._id),
      path: '/survey/for-venue/Ab3dEf7hJk',
      question_count: 2,
      description: '',
      show_progress: true,
      close_at: null,
      published_at: null,
      views: 0,
      created_by: null,
    });
    expect(pub.questions[2].options).toEqual([
      { oid: 'a', label: 'Apple', image_url: null },
      { oid: 'b', label: 'Banana', image_url: null },
    ]);
  });

  it('presents a response with readable items, or bare when its survey is gone', () => {
    const r = {
      _id: new Types.ObjectId(),
      survey_id: new Types.ObjectId(),
      audience: 'VENUE',
      mode: 'AUTH',
      status: 'COMPLETED',
      answers: [{ qid: 'pick', value: 'a', values: [] }],
      matched_leads: [{ entity_type: 'VENUE_LEAD', lead_id: 'L1', name: 'Blue Door' }],
      created_at: new Date('2026-12-03T00:00:00Z'),
    } as unknown as IExternalSurveyResponse;
    const pub = toResponsePub(r, survey());
    expect(pub).toMatchObject({ question_count: 2, progress: 0, email_verified: false, matched_leads: [{ entity_type: 'VENUE_LEAD', lead_id: 'L1', name: 'Blue Door' }] });
    expect(pub.items.find((i) => i.qid === 'pick')?.answer).toBe('Apple');
    expect(pub.tracking).toEqual({ utm_source: null, utm_medium: null, utm_campaign: null, utm_content: null, referrer: null, device: null, locale: null });
    expect(toResponsePub(r, null)).toMatchObject({ survey_title: '', survey_code: '', question_count: 0, items: [] });
  });
});

describe('insight maths', () => {
  it('rounds a rate to three places and calls an empty denominator "not enough data"', () => {
    expect(rate(1, 3)).toBe(0.333);
    expect(rate(0, 0)).toBeNull();
  });

  it('scores NPS as promoters minus detractors', () => {
    expect(npsOf([10, 9, 8, 7, 6, 0])).toEqual({ score: 0, promoters: 2, passives: 2, detractors: 2 });
    expect(npsOf([10, 10, 3])).toEqual({ score: 33, promoters: 2, passives: 0, detractors: 1 });
    expect(npsOf([])).toEqual({ score: null, promoters: 0, passives: 0, detractors: 0 });
  });

  it('clamps the window to between 1 and 365 days', () => {
    const now = Date.UTC(2026, 11, 7);
    expect(since(0, now)).toEqual(new Date(now - 86_400_000));
    expect(since(9999, now)).toEqual(new Date(now - 365 * 86_400_000));
    expect(since(30, now)).toEqual(new Date(now - 30 * 86_400_000));
  });
});
