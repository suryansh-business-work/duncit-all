import { describe, expect, it } from 'vitest';
import { formatDurationBetween, formatElapsedMs } from '../src/duration';

const start = new Date('2026-06-07T12:00:00Z');
const at = (iso: string) => new Date(iso);

describe('formatDurationBetween', () => {
  it('returns null when either side is missing or not a real date', () => {
    expect(formatDurationBetween(null, start)).toBeNull();
    expect(formatDurationBetween(start, null)).toBeNull();
    expect(formatDurationBetween(new Date(Number.NaN), start)).toBeNull();
    expect(formatDurationBetween(start, new Date('bad'))).toBeNull();
  });

  it('returns null when the end is not after the start', () => {
    expect(formatDurationBetween(start, start)).toBeNull();
    expect(formatDurationBetween(start, at('2026-06-07T11:00:00Z'))).toBeNull();
  });

  it('returns null when the gap rounds down to zero minutes', () => {
    expect(formatDurationBetween(start, at('2026-06-07T12:00:20Z'))).toBeNull();
  });

  it('formats minutes, hours and days, dropping the zero parts', () => {
    expect(formatDurationBetween(start, at('2026-06-07T12:45:00Z'))).toBe('45m');
    expect(formatDurationBetween(start, at('2026-06-07T14:00:00Z'))).toBe('2h');
    expect(formatDurationBetween(start, at('2026-06-07T14:30:00Z'))).toBe('2h 30m');
    expect(formatDurationBetween(start, at('2026-06-09T15:00:00Z'))).toBe('2d 3h');
    expect(formatDurationBetween(start, at('2026-06-08T12:00:00Z'))).toBe('1d');
    expect(formatDurationBetween(start, at('2026-06-08T12:05:00Z'))).toBe('1d 5m');
  });

  it('rounds a partial minute to the nearest whole minute', () => {
    expect(formatDurationBetween(start, at('2026-06-07T12:00:40Z'))).toBe('1m');
  });
});

describe('formatElapsedMs', () => {
  it('reads "0m" for nothing, a negative, or a value that is not a number', () => {
    expect(formatElapsedMs(0)).toBe('0m');
    expect(formatElapsedMs(-5000)).toBe('0m');
    expect(formatElapsedMs(null)).toBe('0m');
    expect(formatElapsedMs(undefined)).toBe('0m');
    expect(formatElapsedMs(Number.NaN)).toBe('0m');
    expect(formatElapsedMs(Number.POSITIVE_INFINITY)).toBe('0m');
  });

  it('writes whole seconds under a minute, never "0s" for a real moment', () => {
    expect(formatElapsedMs(300)).toBe('1s');
    expect(formatElapsedMs(40_000)).toBe('40s');
    expect(formatElapsedMs(59_400)).toBe('59s');
  });

  it('rounds to whole minutes from a minute up, dropping the zero parts', () => {
    expect(formatElapsedMs(59_500)).toBe('1m');
    expect(formatElapsedMs(12 * 60_000 + 20_000)).toBe('12m');
    expect(formatElapsedMs(60 * 60_000)).toBe('1h');
    expect(formatElapsedMs(85 * 60_000)).toBe('1h 25m');
    expect(formatElapsedMs(51 * 60 * 60_000)).toBe('2d 3h');
  });
});
