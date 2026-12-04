import { describe, expect, it } from 'vitest';
import { samplingDefaults, samplingSchema, toSamplingInput, type SamplingValues } from './sampling-form.types';

const schema = samplingSchema({
  rateRange: 'rateRange',
  rateRequired: 'rateRequired',
  scopedRate: 'scopedRate',
  matchRequired: 'matchRequired',
  reasonRequired: 'reasonRequired',
  reasonTooLong: 'reasonTooLong',
});
const values = (over: Partial<SamplingValues>): SamplingValues => ({ ...samplingDefaults(1, 0.1), reason: 'cut volume', ...over });
const issues = (input: SamplingValues) => {
  const result = schema.safeParse(input);
  return result.success ? [] : result.error.issues.map((issue) => `${issue.path.join('.')}:${issue.message}`);
};

describe('Clickstream sampling', () => {
  it('takes shares between 0 and 1 for everybody', () => {
    expect(issues(values({ sample_rate: 0.5 }))).toEqual([]);
    expect(issues(values({ sample_rate: 1.5 }))).toEqual(['sample_rate:rateRange']);
    expect(issues(values({ replay_sample_rate: -0.1 }))).toEqual(['replay_sample_rate:rateRange']);
  });

  it('needs at least one share', () => {
    expect(issues(values({ sample_rate: Number.NaN, replay_sample_rate: Number.NaN }))).toEqual(['sample_rate:rateRequired']);
  });

  it('needs a match and an event share for one scope', () => {
    expect(issues(values({ scope: 'PLATFORM', match: '' }))).toEqual(['match:matchRequired']);
    expect(issues(values({ scope: 'PLATFORM', match: 'ios', sample_rate: Number.NaN }))).toEqual(['sample_rate:scopedRate']);
    expect(issues(values({ scope: 'PLATFORM', match: 'ios' }))).toEqual([]);
  });

  it('sends a scope and match only when scoped, and blanks as null', () => {
    expect(toSamplingInput(values({ sample_rate: 0.3, replay_sample_rate: Number.NaN }))).toEqual({
      sample_rate: 0.3,
      replay_sample_rate: null,
      scope: null,
      match: null,
      expires_at: null,
      reason: 'cut volume',
    });
    expect(toSamplingInput(values({ scope: 'SEGMENT', match: 'anonymous' }))).toMatchObject({ scope: 'SEGMENT', match: 'anonymous' });
  });
});
