import { DASHBOARD_PERIODS, DEFAULT_PERIOD, dashboardWindow } from '../dashboardPeriod';

// 13 Dec 2026, 10:00 in Kolkata.
const NOW = new Date('2026-12-13T04:30:00.000Z');
const KOLKATA = 'Asia/Kolkata';

describe('dashboardWindow', () => {
  it('offers today, week, month, 3 months, year, financial year and custom, opening on today', () => {
    expect(DASHBOARD_PERIODS).toEqual([
      'TODAY',
      'THIS_WEEK',
      'THIS_MONTH',
      'LAST_3_MONTHS',
      'THIS_YEAR',
      'THIS_FINANCIAL_YEAR',
      'CUSTOM',
    ]);
    expect(DEFAULT_PERIOD).toEqual({ preset: 'TODAY', from: '', to: '' });
  });

  it('covers today from Kolkata midnight to the last instant of the day', () => {
    const window = dashboardWindow(DEFAULT_PERIOD, NOW, KOLKATA);
    expect(window.days).toEqual({ from: '2026-12-13', to: '2026-12-13' });
    expect(window.from).toBe('2026-12-12T18:30:00.000Z');
    expect(window.to).toBe('2026-12-13T18:29:59.999Z');
  });

  it('starts this week on Monday, so a Sunday covers the whole week', () => {
    const window = dashboardWindow({ preset: 'THIS_WEEK', from: '', to: '' }, NOW, KOLKATA);
    expect(window.days).toEqual({ from: '2026-12-07', to: '2026-12-13' });
  });

  it('starts this year on 1 January', () => {
    const window = dashboardWindow({ preset: 'THIS_YEAR', from: '', to: '' }, NOW, KOLKATA);
    expect(window.days).toEqual({ from: '2026-01-01', to: '2026-12-13' });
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
