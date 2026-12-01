import { dailyLimit, dailyLimitView, isOverDailyLimit } from '../../messagingLimit';

describe('how many people a messaging limit is', () => {
  it.each([
    ['TIER_50', 50],
    ['TIER_250', 250],
    ['TIER_2K', 2_000],
    ['TIER_10K', 10_000],
    ['TIER_100K', 100_000],
    ['TIER_UNLIMITED', null],
    ['UNLIMITED', null],
    ['TIER_NOT_SET', 'NOT_SET'],
    ['tier_2k', 2_000],
    ['  Tier_10K \n', 10_000],
    // A size Meta has not announced, and the one it retired.
    ['TIER_5K', 5_000],
    ['TIER_500', 500],
    ['TIER_1K', 1_000],
    // The webhook's plain number, as a number and as it is stored.
    [2_000, 2_000],
    ['2000', 2_000],
    [250, 250],
    [-1, null],
    ['-1', null],
  ])('%p is %p', (raw, limit) => {
    expect(dailyLimit(raw)).toBe(limit);
  });

  it('TIER_2K is 2,000 people, and never 2', () => {
    expect(dailyLimit('TIER_2K')).toBe(2_000);
    expect(dailyLimit('TIER_2K')).not.toBe(2);
  });

  it.each(['tier_1', 'tier_2', 'TIER_2', 'TIER_3', 'TIER_4', '2', 'TIER_49', 'TIER_0', 'TIER_0K'])(
    '%p is a place in a ladder or nothing at all, not a count',
    (raw) => {
      expect(dailyLimit(raw)).toBeUndefined();
    }
  );

  it.each([null, undefined, '', '   ', 'garbage', 'TIER_', 'TIER_K', 'TIER_2M', 'TIER_2K_PLUS', 'MY_TIER_2K', '2K', '-5', 'constructor', NaN, 0, -2, 2.5, Infinity, {}, ['TIER_2K'], true])(
    '%p cannot be read',
    (raw) => {
      expect(dailyLimit(raw)).toBeUndefined();
    }
  );
});

describe('the limit as the API answers it', () => {
  it.each([
    ['TIER_2K', 2_000, 'LIMITED'],
    ['TIER_UNLIMITED', null, 'UNLIMITED'],
    ['TIER_NOT_SET', null, 'NOT_SET'],
    ['tier_2', null, 'UNKNOWN'],
    ['', null, 'UNKNOWN'],
  ])('%p is %p, %p', (raw, daily_limit, daily_limit_state) => {
    expect(dailyLimitView(raw)).toEqual({ daily_limit, daily_limit_state });
  });
});

describe('an audience against the limit', () => {
  it.each([
    ['TIER_2K', 2_000, false],
    ['TIER_2K', 2_001, true],
    ['TIER_2K', 3, false],
    ['TIER_UNLIMITED', 1_000_000, false],
    ['TIER_NOT_SET', 1_000_000, false],
    ['tier_2', 3, false],
    ['', 1_000_000, false],
  ])('%p with %p people is over: %p', (raw, people, over) => {
    expect(isOverDailyLimit(raw, people)).toBe(over);
  });
});
