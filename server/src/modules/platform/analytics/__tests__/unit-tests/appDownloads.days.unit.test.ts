jest.mock('@utils/app-time', () => ({ getAppTimeZone: () => 'Asia/Kolkata' }));

import { GraphQLError } from 'graphql';
import {
  addDays,
  appZone,
  daysIn,
  eachDay,
  instantsOf,
  previousRange,
  requestedRange,
  summaryPeriods,
  today,
} from '../../appDownloads/appDownloads.days';

/** 19:00 UTC on the 4th is 00:30 on the 5th in Kolkata. */
const NOW = new Date('2026-12-04T19:00:00Z');

/** Runs `fn` and returns the GraphQLError it throws. */
function refusal(fn: () => unknown): GraphQLError {
  try {
    fn();
  } catch (error) {
    if (error instanceof GraphQLError) return error;
    throw error;
  }
  throw new Error('expected a refusal');
}

describe('addDays', () => {
  it('moves forward and back across month, year and leap-day boundaries', () => {
    expect(addDays('2026-12-04', 1)).toBe('2026-12-05');
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
    expect(addDays('2026-03-01', -1)).toBe('2026-02-28');
    expect(addDays('2028-02-28', 1)).toBe('2028-02-29');
    expect(addDays('2026-12-04', 0)).toBe('2026-12-04');
  });
});

describe('daysIn', () => {
  it('counts an inclusive range, one for a single day', () => {
    expect(daysIn({ from: '2026-12-04', to: '2026-12-04' })).toBe(1);
    expect(daysIn({ from: '2026-12-01', to: '2026-12-07' })).toBe(7);
    expect(daysIn({ from: '2026-02-01', to: '2026-03-01' })).toBe(29);
  });

  it('is 0 for a reversed range', () => {
    expect(daysIn({ from: '2026-12-05', to: '2026-12-04' })).toBe(0);
    expect(daysIn({ from: '2026-12-31', to: '2026-01-01' })).toBe(0);
  });
});

describe('eachDay', () => {
  it('lists every day oldest first, across a month end', () => {
    expect(eachDay({ from: '2026-11-29', to: '2026-12-02' })).toEqual(['2026-11-29', '2026-11-30', '2026-12-01', '2026-12-02']);
    expect(eachDay({ from: '2026-12-04', to: '2026-12-04' })).toEqual(['2026-12-04']);
  });

  it('is empty for a reversed range', () => {
    expect(eachDay({ from: '2026-12-05', to: '2026-12-04' })).toEqual([]);
  });
});

describe('appZone and today', () => {
  afterEach(() => jest.useRealTimers());

  it('reads the admin zone', () => {
    expect(appZone()).toBe('Asia/Kolkata');
  });

  it('is the calendar day in the admin zone, which can be a day ahead of UTC', () => {
    expect(today(NOW)).toBe('2026-12-05');
    expect(today(NOW, 'UTC')).toBe('2026-12-04');
    expect(today(NOW, 'America/Los_Angeles')).toBe('2026-12-04');
    expect(today(new Date('2026-12-04T18:29:59Z'))).toBe('2026-12-04');
    expect(today(new Date('2026-12-04T18:30:00Z'))).toBe('2026-12-05');
  });

  it('defaults to the current instant', () => {
    jest.useFakeTimers({ now: NOW, doNotFake: ['nextTick', 'queueMicrotask'] });
    expect(today()).toBe('2026-12-05');
  });
});

describe('instantsOf', () => {
  it('covers the Kolkata days from midnight to the midnight after the last one', () => {
    expect(instantsOf({ from: '2026-12-01', to: '2026-12-03' })).toEqual({
      start: new Date('2026-11-30T18:30:00.000Z'),
      end: new Date('2026-12-03T18:30:00.000Z'),
    });
  });

  it('cuts the same dates on another zone when one is given', () => {
    expect(instantsOf({ from: '2026-12-01', to: '2026-12-01' }, 'America/Los_Angeles')).toEqual({
      start: new Date('2026-12-01T08:00:00.000Z'),
      end: new Date('2026-12-02T08:00:00.000Z'),
    });
    expect(instantsOf({ from: '2026-12-01', to: '2026-12-01' }, 'UTC')).toEqual({
      start: new Date('2026-12-01T00:00:00.000Z'),
      end: new Date('2026-12-02T00:00:00.000Z'),
    });
  });
});

describe('requestedRange', () => {
  afterEach(() => jest.useRealTimers());

  it('keeps a valid range as asked', () => {
    expect(requestedRange('2026-11-01', '2026-11-30', NOW)).toEqual({ from: '2026-11-01', to: '2026-11-30' });
  });

  it('defaults to the last 30 days ending today in Kolkata when either end is missing', () => {
    const last30 = { from: '2026-11-06', to: '2026-12-05' };
    expect(requestedRange(undefined, undefined, NOW)).toEqual(last30);
    expect(requestedRange(null, null, NOW)).toEqual(last30);
    expect(requestedRange('2026-11-01', null, NOW)).toEqual(last30);
    expect(requestedRange(null, '2026-11-30', NOW)).toEqual(last30);
    expect(requestedRange('', '2026-11-30', NOW)).toEqual(last30);
  });

  it('defaults to the current instant', () => {
    jest.useFakeTimers({ now: NOW, doNotFake: ['nextTick', 'queueMicrotask'] });
    expect(requestedRange()).toEqual({ from: '2026-11-06', to: '2026-12-05' });
  });

  it('accepts a range ending today in Kolkata even though it is still yesterday in UTC', () => {
    expect(requestedRange('2026-12-05', '2026-12-05', NOW)).toEqual({ from: '2026-12-05', to: '2026-12-05' });
  });

  it('refuses a range ending after today', () => {
    const error = refusal(() => requestedRange('2026-12-01', '2026-12-06', NOW));
    expect(error.message).toBe('The range cannot end after today.');
    expect(error.extensions.code).toBe('BAD_USER_INPUT');
  });

  it('refuses a malformed, reversed or over-long range', () => {
    const malformed = refusal(() => requestedRange('2026-12-1', '2026-12-04', NOW));
    expect(malformed.message).toBe('Dates must be written yyyy-MM-dd.');
    expect(malformed.extensions.code).toBe('BAD_USER_INPUT');
    expect(refusal(() => requestedRange('2026-12-04', '2026-12-01', NOW)).message).toBe(
      'The start date must be on or before the end date.'
    );
    expect(refusal(() => requestedRange('2025-01-01', '2026-01-02', NOW)).message).toBe('A range can cover at most a year.');
  });

  it('allows a range of exactly 366 days', () => {
    expect(requestedRange('2025-01-01', '2026-01-01', NOW)).toEqual({ from: '2025-01-01', to: '2026-01-01' });
  });
});

describe('previousRange', () => {
  it('is the same number of days just before', () => {
    expect(previousRange({ from: '2026-12-01', to: '2026-12-07' })).toEqual({ from: '2026-11-24', to: '2026-11-30' });
    expect(previousRange({ from: '2026-12-05', to: '2026-12-05' })).toEqual({ from: '2026-12-04', to: '2026-12-04' });
    expect(previousRange({ from: '2027-01-01', to: '2027-01-31' })).toEqual({ from: '2026-12-01', to: '2026-12-31' });
  });
});

describe('summaryPeriods', () => {
  afterEach(() => jest.useRealTimers());

  const expected = [
    { key: 'TODAY', from: '2026-12-05', to: '2026-12-05' },
    { key: 'YESTERDAY', from: '2026-12-04', to: '2026-12-04' },
    { key: 'LAST_7_DAYS', from: '2026-11-29', to: '2026-12-05' },
    { key: 'LAST_30_DAYS', from: '2026-11-06', to: '2026-12-05' },
    { key: 'LAST_90_DAYS', from: '2026-09-07', to: '2026-12-05' },
  ];

  it('ends each preset on the Kolkata today; yesterday ends yesterday', () => {
    expect(summaryPeriods(NOW)).toEqual(expected);
  });

  it('defaults to the current instant', () => {
    jest.useFakeTimers({ now: NOW, doNotFake: ['nextTick', 'queueMicrotask'] });
    expect(summaryPeriods()).toEqual(expected);
  });
});
