import { describe, expect, it } from 'vitest';
import {
  REPORT_PERIODS,
  REPORT_PERIOD_LABEL_KEYS,
  reportPeriodRange,
  resolveReportRange,
} from '../src/report-period';

const IST = 'Asia/Kolkata';
/** Thursday 17 Dec 2026, 14:00 in Kolkata. */
const THU = new Date('2026-12-17T08:30:00Z');

describe('report periods', () => {
  it('offers the seven periods in picker order, each with a label key', () => {
    expect(REPORT_PERIODS).toEqual([
      'TODAY',
      'THIS_WEEK',
      'THIS_MONTH',
      'LAST_3_MONTHS',
      'THIS_YEAR',
      'THIS_FINANCIAL_YEAR',
      'CUSTOM',
    ]);
    for (const period of REPORT_PERIODS) expect(REPORT_PERIOD_LABEL_KEYS[period]).toMatch(/^withdraw\.statement\.preset/);
  });

  it('covers just today for Today', () => {
    expect(reportPeriodRange('TODAY', THU, IST)).toEqual({ from: '2026-12-17', to: '2026-12-17' });
  });

  it('starts This week on Monday, and on a Sunday still reaches back to that Monday', () => {
    expect(reportPeriodRange('THIS_WEEK', THU, IST)).toEqual({ from: '2026-12-14', to: '2026-12-17' });
    const sunday = new Date('2026-12-20T10:00:00Z');
    expect(reportPeriodRange('THIS_WEEK', sunday, IST)).toEqual({ from: '2026-12-14', to: '2026-12-20' });
    const monday = new Date('2026-12-21T10:00:00Z');
    expect(reportPeriodRange('THIS_WEEK', monday, IST)).toEqual({ from: '2026-12-21', to: '2026-12-21' });
  });

  it('reads the day in the business time zone, not UTC', () => {
    // 20:00 UTC on 16 Dec is already 17 Dec 01:30 in Kolkata.
    const lateUtc = new Date('2026-12-16T20:00:00Z');
    expect(reportPeriodRange('TODAY', lateUtc, IST)).toEqual({ from: '2026-12-17', to: '2026-12-17' });
  });

  it('runs This year from 1 January and the financial year from 1 April, both up to today', () => {
    expect(reportPeriodRange('THIS_YEAR', THU, IST)).toEqual({ from: '2026-01-01', to: '2026-12-17' });
    expect(reportPeriodRange('THIS_FINANCIAL_YEAR', THU, IST)).toEqual({ from: '2026-04-01', to: '2026-12-17' });
    const march = new Date('2027-03-10T06:00:00Z');
    expect(reportPeriodRange('THIS_FINANCIAL_YEAR', march, IST)).toEqual({ from: '2026-04-01', to: '2027-03-10' });
  });

  it('uses the statement presets for This month and Last 3 months', () => {
    expect(reportPeriodRange('THIS_MONTH', THU, IST)).toEqual({ from: '2026-12-01', to: '2026-12-17' });
    expect(reportPeriodRange('LAST_3_MONTHS', THU, IST)).toEqual({ from: '2026-09-18', to: '2026-12-17' });
  });

  it('leaves Custom to the reader: no range of its own, the picked days when resolved', () => {
    expect(reportPeriodRange('CUSTOM', THU, IST)).toBeNull();
    expect(resolveReportRange({ preset: 'CUSTOM', from: '2026-11-01', to: '2026-11-30' }, THU, IST)).toEqual({
      from: '2026-11-01',
      to: '2026-11-30',
    });
    expect(resolveReportRange({ preset: 'TODAY', from: 'x', to: 'y' }, THU, IST)).toEqual({
      from: '2026-12-17',
      to: '2026-12-17',
    });
  });
});
