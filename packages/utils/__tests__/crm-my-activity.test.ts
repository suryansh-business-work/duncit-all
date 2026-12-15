import { describe, expect, it } from 'vitest';
import {
  CRM_ACTIVITY_DEFAULT_PERIOD,
  CRM_ACTIVITY_PERIODS,
  CRM_ACTIVITY_STEPPED,
  crmActivityCanStepForward,
  crmActivityDay,
  crmActivityIsEmpty,
  crmActivityMonthLabel,
  crmActivityStep,
  crmActivityTiles,
  crmActivityWindow,
  type CrmActivityPick,
} from '../src/crm-my-activity';

// 15 Dec 2026, mid-afternoon on the device's calendar.
const NOW = new Date(2026, 11, 15, 15, 30);
const pick = (over: Partial<CrmActivityPick>): CrmActivityPick => ({ period: 'today', anchor: NOW, ...over });

describe('the periods', () => {
  it('offers today first, as the default, then date, month, last 3 months, year and custom', () => {
    expect(CRM_ACTIVITY_PERIODS).toEqual(['today', 'date', 'month', 'last3Months', 'year', 'custom']);
    expect(CRM_ACTIVITY_DEFAULT_PERIOD).toBe('today');
    expect(CRM_ACTIVITY_STEPPED).toEqual(['date', 'month', 'year']);
  });

  it('writes a day as yyyy-MM-dd with leading zeros', () => {
    expect(crmActivityDay(new Date(2026, 0, 5, 23, 59))).toBe('2026-01-05');
  });
});

describe('crmActivityWindow', () => {
  it('counts today alone', () => {
    expect(crmActivityWindow(pick({}), NOW)).toEqual({ from: '2026-12-15', to: '2026-12-15' });
  });

  it('counts the one day picked, and nothing for a day still to come', () => {
    expect(crmActivityWindow(pick({ period: 'date', anchor: new Date(2026, 10, 3, 9) }), NOW)).toEqual({ from: '2026-11-03', to: '2026-11-03' });
    expect(crmActivityWindow(pick({ period: 'date', anchor: new Date(2026, 11, 16) }), NOW)).toBeNull();
  });

  it('counts a whole past month, and this month only up to today', () => {
    expect(crmActivityWindow(pick({ period: 'month', anchor: new Date(2026, 1, 20) }), NOW)).toEqual({ from: '2026-02-01', to: '2026-02-28' });
    expect(crmActivityWindow(pick({ period: 'month', anchor: NOW }), NOW)).toEqual({ from: '2026-12-01', to: '2026-12-15' });
  });

  it('counts the last three months up to today', () => {
    expect(crmActivityWindow(pick({ period: 'last3Months' }), NOW)).toEqual({ from: '2026-09-16', to: '2026-12-15' });
  });

  it('counts a whole past year, and this year only up to today', () => {
    expect(crmActivityWindow(pick({ period: 'year', anchor: new Date(2025, 6, 1) }), NOW)).toEqual({ from: '2025-01-01', to: '2025-12-31' });
    expect(crmActivityWindow(pick({ period: 'year', anchor: NOW }), NOW)).toEqual({ from: '2026-01-01', to: '2026-12-15' });
  });

  it('counts a custom From–To, and nothing while a day is missing or To is before From', () => {
    expect(crmActivityWindow(pick({ period: 'custom', from: new Date(2026, 10, 1, 18), to: new Date(2026, 10, 30, 8) }), NOW)).toEqual({
      from: '2026-11-01',
      to: '2026-11-30',
    });
    expect(crmActivityWindow(pick({ period: 'custom', from: new Date(2026, 10, 1), to: null }), NOW)).toBeNull();
    expect(crmActivityWindow(pick({ period: 'custom', to: new Date(2026, 10, 1) }), NOW)).toBeNull();
    expect(crmActivityWindow(pick({ period: 'custom', from: new Date(2026, 10, 2), to: new Date(2026, 10, 1) }), NOW)).toBeNull();
  });

  it('reads the clock when none is given', () => {
    const today = crmActivityDay(new Date());
    expect(crmActivityWindow(pick({}))).toEqual({ from: today, to: today });
  });
});

describe('stepping', () => {
  it('moves a day, never overflowing a month', () => {
    expect(crmActivityStep(pick({ period: 'date', anchor: new Date(2026, 2, 1) }), -1)).toEqual(new Date(2026, 1, 28));
  });

  it('moves a month from the 31st onto the 1st of the next month, not two months on', () => {
    expect(crmActivityStep(pick({ period: 'month', anchor: new Date(2026, 0, 31) }), 1)).toEqual(new Date(2026, 1, 1));
  });

  it('moves a year onto its 1 January', () => {
    expect(crmActivityStep(pick({ period: 'year', anchor: new Date(2026, 5, 9) }), -1)).toEqual(new Date(2025, 0, 1));
  });

  it('never steps forward past today', () => {
    expect(crmActivityCanStepForward(pick({ period: 'date', anchor: new Date(2026, 11, 14) }), NOW)).toBe(true);
    expect(crmActivityCanStepForward(pick({ period: 'date', anchor: NOW }), NOW)).toBe(false);
    expect(crmActivityCanStepForward(pick({ period: 'month', anchor: new Date(2026, 10, 1) }), NOW)).toBe(true);
    expect(crmActivityCanStepForward(pick({ period: 'month', anchor: NOW }), NOW)).toBe(false);
    expect(crmActivityCanStepForward(pick({ period: 'year', anchor: NOW }), NOW)).toBe(false);
  });

  it('reads the clock when none is given', () => {
    expect(crmActivityCanStepForward(pick({ period: 'year', anchor: new Date() }))).toBe(false);
  });
});

describe('crmActivityMonthLabel', () => {
  it('names the month and year in the language asked for', () => {
    expect(crmActivityMonthLabel('2026-12-01', 'en-GB')).toBe('December 2026');
  });
});

describe('the tiles', () => {
  const report = {
    calls: 7,
    people_called: 5,
    status_changes: 3,
    manual_logs: 4,
    manual_logs_added: 2,
    manual_logs_edited: 1,
    manual_logs_deleted: 1,
  };

  it('shows calls with how many people, stage changes, and manual logs split three ways, in that order', () => {
    expect(crmActivityTiles(report)).toEqual([
      { key: 'calls', value: 7, hint: { key: 'crmMyActivity.tile.callsHint', vars: { count: 5 } } },
      { key: 'status_changes', value: 3, hint: { key: 'crmMyActivity.tile.statusChangesHint', vars: {} } },
      { key: 'manual_logs', value: 4, hint: { key: 'crmMyActivity.tile.manualLogsHint', vars: { added: 2, edited: 1, deleted: 1 } } },
    ]);
  });

  it('is empty only when nothing at all was done', () => {
    expect(crmActivityIsEmpty(report)).toBe(false);
    expect(crmActivityIsEmpty({ ...report, calls: 0, status_changes: 0, manual_logs: 0 })).toBe(true);
    expect(crmActivityIsEmpty({ ...report, calls: 0, status_changes: 0, manual_logs: 1 })).toBe(false);
  });
});
