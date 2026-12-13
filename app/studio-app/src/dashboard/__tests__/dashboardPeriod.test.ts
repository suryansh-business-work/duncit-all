import { DASHBOARD_PERIODS, DEFAULT_PERIOD, dashboardWindow } from '../period/dashboardPeriod';

// 13 Dec 2026, 10:00 in Kolkata.
const NOW = new Date('2026-12-13T04:30:00.000Z');
const KOLKATA = 'Asia/Kolkata';

describe('dashboardWindow', () => {
  it('offers last month, last 3 months, this financial year and custom, opening on last 3 months', () => {
    expect(DASHBOARD_PERIODS).toEqual([
      'LAST_MONTH',
      'LAST_3_MONTHS',
      'THIS_FINANCIAL_YEAR',
      'CUSTOM',
    ]);
    expect(DEFAULT_PERIOD).toEqual({ preset: 'LAST_3_MONTHS', from: '', to: '' });
  });

  it('covers last month from Kolkata midnight to the last instant of its last day', () => {
    const window = dashboardWindow({ preset: 'LAST_MONTH', from: '', to: '' }, NOW, KOLKATA);
    expect(window.days).toEqual({ from: '2026-11-01', to: '2026-11-30' });
    expect(window.from).toBe('2026-10-31T18:30:00.000Z');
    expect(window.to).toBe('2026-11-30T18:29:59.999Z');
  });

  it('starts the financial year on 1 April in the business time zone', () => {
    const window = dashboardWindow(
      { preset: 'THIS_FINANCIAL_YEAR', from: '', to: '' },
      NOW,
      KOLKATA,
    );
    expect(window.days.from).toBe('2026-04-01');
    expect(window.from).toBe('2026-03-31T18:30:00.000Z');
  });

  it('uses the days typed for a custom period, ignoring the phone’s own zone', () => {
    const window = dashboardWindow(
      { preset: 'CUSTOM', from: '2026-06-10', to: '2026-06-12' },
      NOW,
      KOLKATA,
    );
    expect(window.days).toEqual({ from: '2026-06-10', to: '2026-06-12' });
    expect(window.from).toBe('2026-06-09T18:30:00.000Z');
    expect(window.to).toBe('2026-06-12T18:29:59.999Z');
  });

  it('ends a 23-hour day (a clock change) at its own last instant', () => {
    // New York springs forward on 8 March 2026: that day is 23 hours long.
    const window = dashboardWindow(
      { preset: 'CUSTOM', from: '2026-03-08', to: '2026-03-08' },
      NOW,
      'America/New_York',
    );
    expect(window.from).toBe('2026-03-08T05:00:00.000Z');
    expect(window.to).toBe('2026-03-09T03:59:59.999Z');
  });
});
