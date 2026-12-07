import { describe, expect, it } from 'vitest';
import {
  EXTERNAL_SURVEY_AUDIENCE_KEYS,
  externalSurveyAnswerView,
  externalSurveyAudienceKey,
  externalSurveyDurationMs,
  externalSurveyRespondedAt,
} from '../src/external-survey-records';

describe('externalSurveyAudienceKey', () => {
  it('names each audience the API has with its own label key', () => {
    for (const audience of ['VENUE', 'HOST', 'ECOMM', 'CLUB_ADMIN', 'FREELANCER', 'CREATOR', 'COMMUNITY', 'MEMBER', 'GENERAL']) {
      expect(externalSurveyAudienceKey(audience)).toBe(`externalSurveys.common.audience.${audience}`);
    }
    expect(Object.keys(EXTERNAL_SURVEY_AUDIENCE_KEYS)).toHaveLength(9);
  });

  it('reads an audience this build does not know yet as Everyone', () => {
    expect(externalSurveyAudienceKey('PARTNER')).toBe('externalSurveys.common.audience.GENERAL');
  });
});

describe('externalSurveyAnswerView', () => {
  it('says "not answered" for a skipped or blank answer', () => {
    expect(externalSurveyAnswerView({ type: 'SHORT_TEXT', answer: '' })).toEqual({ kind: 'key', key: 'externalSurveys.common.notAnswered' });
    expect(externalSurveyAnswerView({ type: 'LONG_TEXT', answer: '   ' })).toEqual({ kind: 'key', key: 'externalSurveys.common.notAnswered' });
  });

  it('words a yes / no answer in the reader’s language', () => {
    expect(externalSurveyAnswerView({ type: 'YES_NO', answer: 'YES' })).toEqual({ kind: 'key', key: 'externalSurveys.common.yes' });
    expect(externalSurveyAnswerView({ type: 'YES_NO', answer: 'NO' })).toEqual({ kind: 'key', key: 'externalSurveys.common.no' });
  });

  it('keeps an unexpected yes / no value as the API gave it', () => {
    expect(externalSurveyAnswerView({ type: 'YES_NO', answer: 'Maybe' })).toEqual({ kind: 'text', text: 'Maybe' });
  });

  it('hands a date answer back as a day for the surface to format', () => {
    expect(externalSurveyAnswerView({ type: 'DATE', answer: '2026-12-07' })).toEqual({ kind: 'date', day: '2026-12-07' });
  });

  it('shows every other answer in the API’s own words, trimmed', () => {
    expect(externalSurveyAnswerView({ type: 'MULTI_CHOICE', answer: ' Yoga, Pottery ' })).toEqual({ kind: 'text', text: 'Yoga, Pottery' });
    expect(externalSurveyAnswerView({ type: 'RATING', answer: '4 / 5' })).toEqual({ kind: 'text', text: '4 / 5' });
    // "YES" is only a word for a yes / no question.
    expect(externalSurveyAnswerView({ type: 'SHORT_TEXT', answer: 'YES' })).toEqual({ kind: 'text', text: 'YES' });
  });
});

describe('externalSurveyRespondedAt', () => {
  it('dates a response by when it was completed', () => {
    expect(externalSurveyRespondedAt({ completed_at: '2026-12-05T10:00:00.000Z', created_at: '2026-12-05T09:50:00.000Z' })).toBe('2026-12-05T10:00:00.000Z');
  });

  it('falls back to when it began when it was never completed', () => {
    expect(externalSurveyRespondedAt({ completed_at: null, created_at: '2026-12-05T09:50:00.000Z' })).toBe('2026-12-05T09:50:00.000Z');
    expect(externalSurveyRespondedAt({ created_at: '2026-12-04T08:00:00.000Z' })).toBe('2026-12-04T08:00:00.000Z');
  });
});

describe('externalSurveyDurationMs', () => {
  it('turns seconds into milliseconds', () => {
    expect(externalSurveyDurationMs(95)).toBe(95_000);
  });

  it('is null when the time taken is unknown or not a real length', () => {
    expect(externalSurveyDurationMs(null)).toBeNull();
    expect(externalSurveyDurationMs(undefined)).toBeNull();
    expect(externalSurveyDurationMs(0)).toBeNull();
    expect(externalSurveyDurationMs(-4)).toBeNull();
    expect(externalSurveyDurationMs(Number.NaN)).toBeNull();
  });
});
