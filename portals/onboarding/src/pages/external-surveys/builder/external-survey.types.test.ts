import { describe, expect, it } from 'vitest';
import type { ExternalSurveyDetail } from '../queries';
import { copyQuestion, emptySurveyForm, newQuestion, toSurveyForm, toSurveyInput } from './external-survey.types';

const saved: ExternalSurveyDetail = {
  id: 's1',
  code: 'AbCdEf1234',
  url: 'https://duncit.com/survey/for-venue/AbCdEf1234',
  path: '/survey/for-venue/AbCdEf1234',
  title: 'Venue feedback',
  description: 'Tell us',
  audience: 'VENUE',
  mode: 'AUTH',
  status: 'PUBLISHED',
  cover_image_url: null,
  thank_you_title: 'Thanks',
  thank_you_message: '',
  cta_label: null,
  cta_url: null,
  show_progress: false,
  close_at: '2027-01-31T18:30:00.000Z',
  response_limit: 50,
  updated_at: '2026-12-01T00:00:00.000Z',
  questions: [
    {
      qid: 'q1',
      type: 'SINGLE_CHOICE',
      title: 'Seating?',
      description: null,
      required: true,
      image_url: null,
      placeholder: null,
      min_value: null,
      max_value: null,
      scale_max: null,
      options: [
        { oid: 'o1', label: 'Indoor', image_url: null },
        { oid: 'o2', label: 'Outdoor' },
      ],
    },
    { qid: 'q2', type: 'NUMBER', title: 'Capacity', required: false, options: [], min_value: 1, max_value: 500, scale_max: null },
    { qid: 'q3', type: 'RATING', title: 'Rate us', required: true, options: [], scale_max: 7 },
  ],
};

describe('newQuestion', () => {
  it('gives a choice question two blank options and makes it required', () => {
    const q = newQuestion('MULTI_CHOICE');
    expect(q.options).toHaveLength(2);
    expect(q.required).toBe(true);
    expect(q.qid).toBeNull();
  });

  it('gives a section no options and nothing to require', () => {
    const q = newQuestion('SECTION');
    expect(q.options).toEqual([]);
    expect(q.required).toBe(false);
  });

  it('starts a rating at five stars', () => {
    expect(newQuestion('RATING').scale_max).toBe('5');
  });
});

describe('copyQuestion', () => {
  it('drops the ids so the server mints new ones, keeping the wording', () => {
    const copy = copyQuestion({ ...newQuestion('DROPDOWN'), qid: 'q9', title: 'City', options: [{ oid: 'o9', label: 'Pune', image_url: null }] });
    expect(copy.qid).toBeNull();
    expect(copy.options).toEqual([{ oid: null, label: 'Pune', image_url: null }]);
    expect(copy.title).toBe('City');
  });
});

describe('toSurveyForm', () => {
  it('turns a saved survey into form values, numbers as text and dates as Date', () => {
    const form = toSurveyForm(saved);
    expect(form.close_at?.toISOString()).toBe('2027-01-31T18:30:00.000Z');
    expect(form.response_limit).toBe('50');
    expect(form.cta_label).toBe('');
    expect(form.questions[0].description).toBe('');
    expect(form.questions[0].options[1]).toEqual({ oid: 'o2', label: 'Outdoor', image_url: null });
    expect(form.questions[1].min_value).toBe('1');
    expect(form.questions[1].max_value).toBe('500');
    expect(form.questions[2].scale_max).toBe('7');
    expect(form.questions[0].scale_max).toBe('5');
  });

  it('reads a survey with no close date or limit as blanks', () => {
    const form = toSurveyForm({ ...saved, close_at: null, response_limit: null });
    expect(form.close_at).toBeNull();
    expect(form.response_limit).toBe('');
  });
});

describe('toSurveyInput', () => {
  it('round-trips a saved survey, keeping its ids', () => {
    const input = toSurveyInput(toSurveyForm(saved));
    expect(input.questions[0]).toMatchObject({ qid: 'q1', options: [{ oid: 'o1', label: 'Indoor' }, { oid: 'o2', label: 'Outdoor' }] });
    expect(input.questions[1]).toMatchObject({ min_value: 1, max_value: 500, scale_max: null, options: [] });
    expect(input.questions[2]).toMatchObject({ scale_max: 7, min_value: null });
    expect(input.close_at).toBe('2027-01-31T18:30:00.000Z');
    expect(input.response_limit).toBe(50);
  });

  it('sends blanks as null, trims text, and leaves new ids for the server to mint', () => {
    const values = {
      ...emptySurveyForm(),
      title: '  New  ',
      cta_label: '   ',
      questions: [{ ...newQuestion('SHORT_TEXT'), title: ' Name ', placeholder: '', description: '  ' }],
    };
    const input = toSurveyInput(values);
    expect(input.title).toBe('New');
    expect(input.cta_label).toBeNull();
    expect(input.cta_url).toBeNull();
    expect(input.close_at).toBeNull();
    expect(input.response_limit).toBeNull();
    expect(input.cover_image_url).toBeNull();
    expect(input.questions[0]).not.toHaveProperty('qid');
    expect(input.questions[0]).toMatchObject({ title: 'Name', placeholder: null, description: null, options: [] });
  });

  it('never sends a section as required, nor options for a type that has none', () => {
    const section = { ...newQuestion('SECTION'), title: 'Part 2', required: true, options: [{ oid: null, label: 'x', image_url: null }] };
    const input = toSurveyInput({ ...emptySurveyForm(), questions: [section] });
    expect(input.questions[0].required).toBe(false);
    expect(input.questions[0].options).toEqual([]);
  });

  it('sends a blank number bound as null', () => {
    const number = { ...newQuestion('NUMBER'), title: 'Age', min_value: '', max_value: '99' };
    expect(toSurveyInput({ ...emptySurveyForm(), questions: [number] }).questions[0]).toMatchObject({ min_value: null, max_value: 99 });
  });

  it('sends an option picture with the option, and a new option without an id', () => {
    const picture = { ...newQuestion('IMAGE_CHOICE'), title: 'Pick a look', options: [{ oid: 'o1', label: ' Boho ', image_url: 'https://ik.imagekit.io/boho.png' }, { oid: null, label: 'Classic', image_url: '' }] };
    expect(toSurveyInput({ ...emptySurveyForm(), questions: [picture] }).questions[0].options).toEqual([
      { oid: 'o1', label: 'Boho', image_url: 'https://ik.imagekit.io/boho.png' },
      { label: 'Classic', image_url: null },
    ]);
  });
});
