import { describe, expect, it } from 'vitest';
import { MAX_REASON } from '../reason-form';
import { changedSettings, settingsDefaults, settingsSchema, type SettingSpec } from './settings-form.types';

const SPECS: SettingSpec[] = [
  { name: 'days', label: 'Days', kind: 'int', min: 1, max: 1095 },
  { name: 'rate', label: 'Rate', kind: 'float', min: 0, max: 1 },
  { name: 'wifi_only', label: 'Wi-Fi only', kind: 'boolean' },
];
const schema = settingsSchema(SPECS, {
  range: (min, max) => `range:${min}-${max}`,
  whole: 'whole',
  reasonRequired: 'reasonRequired',
  reasonTooLong: 'reasonTooLong',
});
const issues = (values: Record<string, unknown>) => {
  const result = schema.safeParse({ days: 30, rate: 0.5, wifi_only: false, reason: 'tuning', ...values });
  return result.success ? [] : result.error.issues.map((issue) => `${issue.path.join('.')}:${issue.message}`);
};

describe('a group of Clickstream settings', () => {
  it('accepts values inside the server’s bounds with a reason', () => {
    expect(issues({})).toEqual([]);
    expect(issues({ days: 1, rate: 0 })).toEqual([]);
    expect(issues({ days: 1095, rate: 1 })).toEqual([]);
  });

  it('refuses values outside the bounds, fractions where a whole number is due, and blanks', () => {
    expect(issues({ days: 0 })).toEqual(['days:range:1-1095']);
    expect(issues({ days: 1096 })).toEqual(['days:range:1-1095']);
    expect(issues({ days: 2.5 })).toEqual(['days:whole']);
    expect(issues({ rate: 1.5 })).toEqual(['rate:range:0-1']);
    expect(issues({ days: Number.NaN }).length).toBeGreaterThan(0);
  });

  it('always asks why', () => {
    expect(issues({ reason: '  ' })).toEqual(['reason:reasonRequired']);
    expect(issues({ reason: 'x'.repeat(MAX_REASON + 1) })).toEqual(['reason:reasonTooLong']);
  });

  it('starts from the current values and sends only what changed', () => {
    const current = { days: 30, rate: 0.5, wifi_only: true };
    const start = settingsDefaults(SPECS, current);
    expect(start).toEqual({ reason: '', days: 30, rate: 0.5, wifi_only: true });
    expect(settingsDefaults(SPECS, {})).toEqual({ reason: '', days: Number.NaN, rate: Number.NaN, wifi_only: false });
    expect(changedSettings(SPECS, current, { ...start, days: 60, reason: 'longer' })).toEqual({ days: 60 });
    expect(changedSettings(SPECS, current, start)).toEqual({});
  });
});
