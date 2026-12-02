import { describe, expect, it } from 'vitest';
import { MAX_IDS, MAX_OLDER_THAN_DAYS, deleteScopeSchema, emptyDeleteScope, splitList, toDeletionInput, type DeleteScopeValues } from './delete-scope.types';

const schema = deleteScopeSchema({
  typesRequired: 'typesRequired',
  dateRequired: 'dateRequired',
  rangeOrder: 'rangeOrder',
  daysRange: 'daysRange',
  idsRequired: 'idsRequired',
  tooManyIds: 'tooManyIds',
  userRequired: 'userRequired',
  timezoneRequired: 'timezoneRequired',
});

const scope = (over: Partial<DeleteScopeValues>): DeleteScopeValues => ({ ...emptyDeleteScope('Asia/Kolkata'), data_types: ['RAW_EVENTS'], ...over });
const issues = (values: DeleteScopeValues) => {
  const result = schema.safeParse(values);
  return result.success ? [] : result.error.issues.map((issue) => `${issue.path.join('.')}:${issue.message}`);
};

describe('the scope of a Clickstream deletion', () => {
  it('needs at least one data type and a time zone', () => {
    expect(issues(scope({ data_types: [] }))).toEqual(['data_types:typesRequired']);
    expect(issues(scope({ timezone: '  ' }))).toEqual(['timezone:timezoneRequired']);
  });

  it('reads BEFORE, AFTER and ON_DATE with one real day', () => {
    expect(issues(scope({ condition: 'BEFORE', date: '' }))).toEqual(['date:dateRequired']);
    expect(issues(scope({ condition: 'ON_DATE', date: '2026-02-30' }))).toEqual(['date:dateRequired']);
    expect(issues(scope({ condition: 'AFTER', date: '2026-11-01' }))).toEqual([]);
  });

  it('reads BETWEEN with two days in order', () => {
    expect(issues(scope({ condition: 'BETWEEN', from: '2026-11-10', to: '2026-11-01' }))).toEqual(['to:rangeOrder']);
    expect(issues(scope({ condition: 'BETWEEN', from: '', to: '2026-11-01' }))).toEqual(['from:dateRequired']);
    expect(issues(scope({ condition: 'BETWEEN', from: '2026-11-01', to: '2026-11-01' }))).toEqual([]);
  });

  it('keeps OLDER_THAN within one day and the longest retention', () => {
    expect(issues(scope({ older_than_days: 0 }))).toEqual(['older_than_days:daysRange']);
    expect(issues(scope({ older_than_days: Number.NaN }))).toEqual(['older_than_days:daysRange']);
    expect(issues(scope({ older_than_days: 2.5 }))).toEqual(['older_than_days:daysRange']);
    expect(issues(scope({ older_than_days: MAX_OLDER_THAN_DAYS + 1 }))).toEqual(['older_than_days:daysRange']);
    expect(issues(scope({ older_than_days: MAX_OLDER_THAN_DAYS }))).toEqual([]);
  });

  it('needs ids for selected records and sessions, at most a thousand', () => {
    expect(issues(scope({ condition: 'SELECTED_RECORDS', record_ids: ' , ' }))).toEqual(['record_ids:idsRequired']);
    const many = Array.from({ length: MAX_IDS + 1 }, (_v, i) => `s${i}`).join(',');
    expect(issues(scope({ condition: 'SELECTED_SESSIONS', session_ids: many }))).toEqual(['session_ids:tooManyIds']);
  });

  it('needs a person for USER and nothing more for ALL_MATCHING', () => {
    expect(issues(scope({ condition: 'USER', user_id: '' }))).toEqual(['user_id:userRequired']);
    expect(issues(scope({ condition: 'ALL_MATCHING' }))).toEqual([]);
  });

  it('splits id lists on commas, spaces and lines, without blanks or repeats', () => {
    expect(splitList('a, b\nc  a,,')).toEqual(['a', 'b', 'c']);
  });

  it('sends only what the condition reads and the filters that are set', () => {
    expect(toDeletionInput(scope({ condition: 'BETWEEN', from: '2026-10-01', to: '2026-10-31', date: '2026-01-01', platform: 'ios', event_names: 'tap, view' }))).toEqual({
      data_types: ['RAW_EVENTS'],
      condition: 'BETWEEN',
      timezone: 'Asia/Kolkata',
      date: undefined,
      from: '2026-10-01',
      to: '2026-10-31',
      older_than_days: undefined,
      record_ids: undefined,
      session_ids: undefined,
      user_id: undefined,
      platform: 'ios',
      app_version: undefined,
      screen_name: undefined,
      component_id: undefined,
      event_names: ['tap', 'view'],
    });
  });
});
