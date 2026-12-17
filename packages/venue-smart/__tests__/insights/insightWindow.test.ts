import { describe, expect, it } from 'vitest';
import { DEFAULT_INSIGHT_PERIOD, insightWindow } from '../../src/insights/insightWindow';
import { NOW } from './insightFixtures';

describe('insightWindow', () => {
  it('reads today from midnight to the last instant of the day in the business time zone', () => {
    expect(insightWindow(DEFAULT_INSIGHT_PERIOD, NOW, 'Asia/Kolkata')).toEqual({
      from: '2026-12-16T18:30:00.000Z',
      to: '2026-12-17T18:29:59.999Z',
      days: { from: '2026-12-17', to: '2026-12-17' },
    });
  });

  it('reads this week from its Monday to today', () => {
    const window = insightWindow({ preset: 'THIS_WEEK', from: '', to: '' }, NOW, 'Asia/Kolkata');
    expect(window.days).toEqual({ from: '2026-12-14', to: '2026-12-17' });
    expect(window.from).toBe('2026-12-13T18:30:00.000Z');
  });

  it('ends a custom period on the last instant of its last day, also across a clock change', () => {
    const window = insightWindow({ preset: 'CUSTOM', from: '2026-03-07', to: '2026-03-08' }, NOW, 'America/New_York');
    expect(window.from).toBe('2026-03-07T05:00:00.000Z');
    // 8 March 2026 is 23 hours long in New York: the next midnight is at 04:00 UTC.
    expect(window.to).toBe('2026-03-09T03:59:59.999Z');
  });
});
