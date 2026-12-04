import { describe, expect, it } from 'vitest';
import { MAX_PERSON_DAYS, emptyRule, ruleSchema, toRuleInput, toRuleValues, type RuleValues } from './rule-form.types';

const NOW = new Date('2026-12-02T10:00:00.000Z');
const DAY = 24 * 60 * 60 * 1000;
const schema = ruleSchema(
  {
    matchRequired: 'matchRequired',
    globalMatch: 'globalMatch',
    overlap: 'overlap',
    nothingSet: 'nothingSet',
    rateRange: 'rateRange',
    windowOrder: 'windowOrder',
    personEnd: 'personEnd',
    reasonRequired: 'reasonRequired',
    reasonTooLong: 'reasonTooLong',
  },
  () => NOW
);
const rule = (over: Partial<RuleValues>): RuleValues => ({ ...emptyRule('PLATFORM'), match: 'android', turn_on: ['heatmaps'], reason: 'pilot on android', ...over });
const issues = (values: RuleValues) => {
  const result = schema.safeParse(values);
  return result.success ? [] : result.error.issues.map((issue) => `${issue.path.join('.')}:${issue.message}`);
};

describe('a Clickstream configuration rule', () => {
  it('accepts a scoped rule that changes something', () => {
    expect(issues(rule({}))).toEqual([]);
    expect(issues(rule({ turn_on: [], sample_rate: 0.25 }))).toEqual([]);
  });

  it('needs a match, and * for a global rule', () => {
    expect(issues(rule({ match: '  ' }))).toEqual(['match:matchRequired']);
    expect(issues(rule({ scope: 'GLOBAL', match: 'android' }))).toEqual(['match:globalMatch']);
    expect(issues(rule({ scope: 'GLOBAL', match: '*' }))).toEqual([]);
  });

  it('refuses a switch turned both on and off, a rule that changes nothing, and a rate outside 0 to 1', () => {
    expect(issues(rule({ turn_on: ['heatmaps'], turn_off: ['heatmaps'] }))).toEqual(['turn_off:overlap']);
    expect(issues(rule({ turn_on: [] }))).toEqual(['turn_on:nothingSet']);
    expect(issues(rule({ sample_rate: 1.2 }))).toEqual(['sample_rate:rateRange']);
  });

  it('keeps its window in order', () => {
    expect(issues(rule({ starts_at: new Date(NOW.getTime() + 2 * DAY), expires_at: new Date(NOW.getTime() + DAY) }))).toEqual(['expires_at:windowOrder']);
  });

  it(`ends capture for one person within ${MAX_PERSON_DAYS} days`, () => {
    expect(issues(rule({ scope: 'USER', match: 'u1', expires_at: null }))).toEqual(['expires_at:personEnd']);
    expect(issues(rule({ scope: 'USER', match: 'u1', expires_at: new Date(NOW.getTime() + 31 * DAY) }))).toEqual(['expires_at:personEnd']);
    expect(issues(rule({ scope: 'USER', match: 'u1', expires_at: new Date(NOW.getTime() + 7 * DAY) }))).toEqual([]);
    // Turning capture OFF for one person needs no end.
    expect(issues(rule({ scope: 'USER', match: 'u1', turn_on: [], turn_off: ['session_replay'] }))).toEqual([]);
  });

  it('round-trips a saved rule through the form', () => {
    const saved = {
      __typename: 'ClickstreamRule' as const,
      id: 'r1',
      scope: 'SCREEN',
      match: 'Checkout*',
      match_label: '',
      platform: 'ios',
      features: [
        { key: 'screen_recording', enabled: true },
        { key: 'heatmaps', enabled: false },
      ],
      sample_rate: null,
      enabled: true,
      starts_at: null,
      expires_at: '2026-12-10T00:00:00.000Z',
      live: true,
      reason: 'old',
      updated_at: '2026-12-01T00:00:00.000Z',
    };
    const values = toRuleValues(saved);
    expect(values.turn_on).toEqual(['screen_recording']);
    expect(values.turn_off).toEqual(['heatmaps']);
    expect(values.reason).toBe('');
    expect(toRuleInput({ ...values, reason: ' recording pilot ' })).toEqual({
      id: 'r1',
      scope: 'SCREEN',
      match: 'Checkout*',
      platform: 'ios',
      switches: [
        { key: 'screen_recording', enabled: true },
        { key: 'heatmaps', enabled: false },
      ],
      sample_rate: null,
      enabled: true,
      starts_at: null,
      expires_at: '2026-12-10T00:00:00.000Z',
      reason: 'recording pilot',
    });
  });
});
