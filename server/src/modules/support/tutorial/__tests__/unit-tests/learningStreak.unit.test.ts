/**
 * Study days are calendar days in the admin's time zone, handled as plain
 * yyyy-MM-dd strings: a streak never depends on the zone of the machine.
 */
import { currentStreak, longestGap, longestStreak, shiftDay } from '../../learningStreak';

describe('shiftDay', () => {
  it('moves a day across month and year ends', () => {
    expect(shiftDay('2026-12-31', 1)).toBe('2027-01-01');
    expect(shiftDay('2026-03-01', -1)).toBe('2026-02-28');
    expect(shiftDay('2028-03-01', -1)).toBe('2028-02-29');
    expect(shiftDay('2026-12-24', 0)).toBe('2026-12-24');
  });

  it('is exact across a daylight saving change', () => {
    expect(shiftDay('2026-03-08', 1)).toBe('2026-03-09');
    expect(shiftDay('2026-11-01', -1)).toBe('2026-10-31');
  });
});

describe('currentStreak', () => {
  const days = ['2026-12-20', '2026-12-21', '2026-12-22', '2026-12-23', '2026-12-24'];

  it('counts the run that ends on the day asked', () => {
    expect(currentStreak(days, '2026-12-24')).toBe(5);
  });

  it('keeps yesterday’s run alive while today has no study yet', () => {
    expect(currentStreak(days.slice(0, 4), '2026-12-24')).toBe(4);
  });

  it('is 0 when neither today nor yesterday was a study day', () => {
    expect(currentStreak(days.slice(0, 3), '2026-12-24')).toBe(0);
    expect(currentStreak([], '2026-12-24')).toBe(0);
  });

  it('stops at the first missing day', () => {
    expect(currentStreak(['2026-12-20', '2026-12-22', '2026-12-23', '2026-12-24'], '2026-12-24')).toBe(3);
  });

  it('counts a day given twice once', () => {
    expect(currentStreak(['2026-12-23', '2026-12-23', '2026-12-24'], '2026-12-24')).toBe(2);
  });
});

describe('longestStreak', () => {
  it('finds the longest run of consecutive days, in any order', () => {
    expect(longestStreak(['2026-12-10', '2026-12-01', '2026-12-02', '2026-12-03', '2026-12-11', '2026-12-12', '2026-12-13', '2026-12-14'])).toBe(5);
  });

  it('is 1 for a single day, 0 for none and counts across a year end', () => {
    expect(longestStreak(['2026-12-01'])).toBe(1);
    expect(longestStreak([])).toBe(0);
    expect(longestStreak(['2026-12-31', '2027-01-01', '2027-01-02'])).toBe(3);
  });
});

describe('longestGap', () => {
  it('is the most days without study between two study days', () => {
    expect(longestGap(['2026-12-01', '2026-12-02', '2026-12-06', '2026-12-08'], 10)).toBe(3);
  });

  it('is 0 when every day between the first and the last was a study day', () => {
    expect(longestGap(['2026-12-01', '2026-12-02', '2026-12-03'], 3)).toBe(0);
    expect(longestGap(['2026-12-05'], 7)).toBe(0);
  });

  it('is the whole period when there was no study at all', () => {
    expect(longestGap([], 7)).toBe(7);
  });
});
