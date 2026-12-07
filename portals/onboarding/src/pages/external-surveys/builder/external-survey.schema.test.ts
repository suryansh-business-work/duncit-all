import { describe, expect, it } from 'vitest';
import type { Translate } from '../labels';
import { buildSurveySchema, isHttpUrl } from './external-survey.schema';
import { emptySurveyForm, newQuestion, type ExternalSurveyFormValues, type QuestionValues } from './external-survey.types';

const t = ((key: string, options?: { vars?: Record<string, unknown> }) => (options?.vars ? `${key}|${JSON.stringify(options.vars)}` : key)) as Translate;
const schema = buildSurveySchema(t);
const V = 'externalSurveys.builder.validation';

const valid = (patch: Partial<ExternalSurveyFormValues> = {}): ExternalSurveyFormValues => ({ ...emptySurveyForm(), title: 'Survey', ...patch });
const question = (type: QuestionValues['type'], patch: Partial<QuestionValues> = {}): QuestionValues => ({ ...newQuestion(type), title: 'Q', ...patch });

/** Every problem as "path → message", so a test can say which field it is about. */
const problems = (values: ExternalSurveyFormValues) => {
  const result = schema.safeParse(values);
  return result.success ? [] : result.error.issues.map((issue) => `${issue.path.join('.')} → ${issue.message}`);
};

describe('isHttpUrl', () => {
  it.each([
    ['https://duncit.com', true],
    ['http://example.org/x?y=1', true],
    ['ftp://files.example.org', false],
    ['duncit.com', false],
    ['', false],
  ])('%s → %s', (value, expected) => {
    expect(isHttpUrl(value)).toBe(expected);
  });
});

describe('buildSurveySchema', () => {
  it('accepts a draft with a title and no questions', () => {
    expect(problems(valid())).toEqual([]);
  });

  it('needs a title, and refuses one past the limit', () => {
    expect(problems(valid({ title: '   ' }))).toEqual([`title → ${V}.title`]);
    expect(problems(valid({ title: 'x'.repeat(161) }))).toEqual([`title → ${V}.tooLong|{"max":160}`]);
  });

  it('needs every question to have a title', () => {
    expect(problems(valid({ questions: [question('SHORT_TEXT', { title: '' })] }))).toEqual([`questions.0.title → ${V}.questionTitle`]);
  });

  it('needs two options on a choice question, on the options list', () => {
    const one = question('SINGLE_CHOICE', { options: [{ oid: null, label: 'Only', image_url: null }] });
    expect(problems(valid({ questions: [one] }))).toEqual([`questions.0.options → ${V}.twoOptions`]);
  });

  it('refuses two options with the same label, whatever the case', () => {
    const dup = question('DROPDOWN', {
      options: [
        { oid: null, label: 'Pune', image_url: null },
        { oid: null, label: ' pune ', image_url: null },
      ],
    });
    expect(problems(valid({ questions: [dup] }))).toEqual([`questions.0.options → ${V}.sameOption`]);
  });

  it('needs a label on every option', () => {
    const blank = question('MULTI_CHOICE', {
      options: [
        { oid: null, label: 'A', image_url: null },
        { oid: null, label: '', image_url: null },
      ],
    });
    expect(problems(valid({ questions: [blank] }))).toEqual([`questions.0.options.1.label → ${V}.optionLabel`]);
  });

  it('needs a picture on every option of a picture choice, pinned to that option', () => {
    const pics = question('IMAGE_CHOICE', {
      options: [
        { oid: null, label: 'A', image_url: 'https://ik.imagekit.io/a.png' },
        { oid: null, label: 'B', image_url: null },
      ],
    });
    expect(problems(valid({ questions: [pics] }))).toEqual([`questions.0.options.1.image_url → ${V}.optionImage`]);
  });

  it('does not ask a non-choice question for options', () => {
    expect(problems(valid({ questions: [question('YES_NO')] }))).toEqual([]);
  });

  it('refuses a number range whose smallest is above its largest, and text that is not a number', () => {
    expect(problems(valid({ questions: [question('NUMBER', { min_value: '10', max_value: '2' })] }))).toEqual([`questions.0.max_value → ${V}.minAboveMax`]);
    expect(problems(valid({ questions: [question('NUMBER', { min_value: 'abc' })] }))).toEqual([`questions.0.min_value → ${V}.number`]);
    expect(problems(valid({ questions: [question('NUMBER', { min_value: '2', max_value: '2' })] }))).toEqual([]);
  });

  it('keeps a rating between 3 and 10 stars', () => {
    const range = `${V}.ratingRange|{"min":3,"max":10}`;
    expect(problems(valid({ questions: [question('RATING', { scale_max: '2' })] }))).toEqual([`questions.0.scale_max → ${range}`]);
    expect(problems(valid({ questions: [question('RATING', { scale_max: '11' })] }))).toEqual([`questions.0.scale_max → ${range}`]);
    expect(problems(valid({ questions: [question('RATING', { scale_max: '10' })] }))).toEqual([]);
  });

  it('needs both a button label and a link, each reported on the one that is missing', () => {
    expect(problems(valid({ cta_label: 'Visit' }))).toEqual([`cta_url → ${V}.ctaBoth`]);
    expect(problems(valid({ cta_url: 'https://duncit.com' }))).toEqual([`cta_label → ${V}.ctaBoth`]);
    expect(problems(valid({ cta_label: 'Visit', cta_url: 'https://duncit.com' }))).toEqual([]);
  });

  it('refuses a button link that is not a web address', () => {
    expect(problems(valid({ cta_label: 'Visit', cta_url: 'duncit.com' }))).toEqual([`cta_url → ${V}.url`]);
  });

  it('takes a response limit from 1 to a million, whole numbers only', () => {
    const message = `response_limit → ${V}.responseLimit|{"max":1000000}`;
    expect(problems(valid({ response_limit: '0' }))).toEqual([message]);
    expect(problems(valid({ response_limit: '2.5' }))).toEqual([message]);
    expect(problems(valid({ response_limit: '1000001' }))).toEqual([message]);
    expect(problems(valid({ response_limit: '1000000' }))).toEqual([]);
    expect(problems(valid({ response_limit: '' }))).toEqual([]);
  });

  it('caps the number of options and of questions', () => {
    const many = Array.from({ length: 31 }, (_, i) => ({ oid: null, label: `o${i}`, image_url: null }));
    expect(problems(valid({ questions: [question('DROPDOWN', { options: many })] }))).toEqual([`questions.0.options → ${V}.tooManyOptions|{"max":30}`]);
    const hundredAndOne = Array.from({ length: 101 }, () => question('YES_NO'));
    expect(problems(valid({ questions: hundredAndOne }))).toEqual([`questions → ${V}.tooManyQuestions|{"max":100}`]);
  });
});
