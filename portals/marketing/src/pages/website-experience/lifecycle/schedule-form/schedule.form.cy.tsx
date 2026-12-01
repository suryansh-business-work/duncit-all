import { describe, expect, it } from 'vitest';
import { renderHook } from '@testing-library/react';
import { useTranslation } from '@duncit/app-settings';
import { scheduleSchema, toDates, toScheduleValues } from './index';

const ahead = (days: number) => new Date(Date.now() + days * 86_400_000).toISOString();
const wrong = (starts_at: string, ends_at: string, endRequired = false) => {
  const t = renderHook(() => useTranslation()).result.current.t;
  return scheduleSchema(endRequired, t).safeParse({ starts_at, ends_at, timezone: 'Asia/Kolkata' }).error?.issues.map(({ path, message }) => `${path.join('.')}: ${message}`) ?? [];
};

describe('the dates a record is published for', () => {
  it('start ahead and end after that', () => {
    expect(wrong(ahead(1), ahead(2))).toEqual([]);
    expect(wrong(ahead(-1), ahead(2))).toEqual(['starts_at: Pick a start that is still ahead.']);
    expect(wrong(ahead(3), ahead(2))).toEqual(['ends_at: The end must be after the start.']);
    expect(wrong('', '')).toEqual(['starts_at: This is needed.']);
  });

  it('need an end for an occasion, and none for a campaign', () => {
    expect(wrong(ahead(1), '')).toEqual([]);
    expect(wrong(ahead(1), '', true)).toEqual(['ends_at: This is needed.']);
    expect(scheduleSchema(false).safeParse({ starts_at: ahead(1), ends_at: '', timezone: 'UTC' }).success).toBe(true);
  });

  it('are read from the record and sent as moments, or as none', () => {
    expect(toScheduleValues({ starts_at: null, ends_at: '2027-01-02T00:00:00.000Z', timezone: 'UTC' })).toEqual({ starts_at: '', ends_at: '2027-01-02T00:00:00.000Z', timezone: 'UTC' });
    expect(toDates({ starts_at: 'a', ends_at: '', timezone: 'UTC' })).toEqual({ starts_at: 'a', ends_at: null });
    expect(toDates({ starts_at: 'a', ends_at: 'b', timezone: 'UTC' })).toEqual({ starts_at: 'a', ends_at: 'b' });
  });
});
