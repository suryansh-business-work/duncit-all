import { describe, expect, it } from 'vitest';
import {
  LIVE_DESK_FLAGS,
  liveDeskOn,
  liveDeskPaidMethods,
  liveDeskWaitedMinutes,
  liveDeskWaitingOrders,
  STUDIO_OPTION_LIST,
  VENUE_SMART_FLAGS,
} from '../src';

describe('liveDeskOn', () => {
  it('opens on any one of its parts, and stays shut on an unrelated flag', () => {
    for (const flag of LIVE_DESK_FLAGS) expect(liveDeskOn((asked) => asked === flag), flag).toBe(true);
    expect(liveDeskOn((asked) => asked === VENUE_SMART_FLAGS.POS)).toBe(false);
    expect(liveDeskOn(() => false)).toBe(false);
  });

  it('is listed in the Studio on the same flags', () => {
    expect(STUDIO_OPTION_LIST.VENUE.find((item) => item.key === 'smart-live-desk')?.featureFlags).toEqual(LIVE_DESK_FLAGS);
  });
});

describe('liveDeskWaitingOrders', () => {
  it('keeps the orders still to be made, the longest wait first, and leaves the board as it was', () => {
    const cards = [
      { id: 'a', status: 'NEW', age_seconds: 30 },
      { id: 'b', status: 'READY', age_seconds: 900 },
      { id: 'c', status: 'PREPARING', age_seconds: 400 },
      { id: 'd', status: 'SERVED', age_seconds: 5000 },
    ];
    expect(liveDeskWaitingOrders(cards).map((card) => card.id)).toEqual(['c', 'a']);
    expect(cards[0]?.id).toBe('a');
  });
});

describe('liveDeskWaitedMinutes', () => {
  it.each([[0, 1], [59, 1], [60, 1], [61, 2], [600, 10]])('%i seconds reads as %i min', (seconds, minutes) => {
    expect(liveDeskWaitedMinutes(seconds)).toBe(minutes);
  });
});

describe('liveDeskPaidMethods', () => {
  it('shares the total between the methods that took money', () => {
    const by_method = [{ method: 'UPI', paise: 7500 }, { method: 'CASH', paise: 2500 }, { method: 'CARD', paise: 0 }];
    expect(liveDeskPaidMethods({ total_paise: 10000, by_method })).toEqual([
      { method: 'UPI', paise: 7500, percent: 75 },
      { method: 'CASH', paise: 2500, percent: 25 },
    ]);
  });

  it('has none on a day without sales', () => {
    expect(liveDeskPaidMethods({ total_paise: 0, by_method: [{ method: 'UPI', paise: 0 }] })).toEqual([]);
  });
});
