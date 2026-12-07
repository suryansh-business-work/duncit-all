import { describe, expect, it, vi } from 'vitest';
import { durationText, optionsOf, rateText, statusLabel, type Translate } from './labels';

/** Echoes the key and its vars, so each test sees exactly what was asked of the catalogue. */
const t = vi.fn((key: string, options?: { vars?: Record<string, unknown> }) =>
  options?.vars ? `${key}|${JSON.stringify(options.vars)}` : key,
) as unknown as Translate;

describe('rateText', () => {
  it('reads a 0–1 rate as a whole percentage', () => {
    expect(rateText(t, 0.456)).toBe('46%');
    expect(rateText(t, 1)).toBe('100%');
  });

  it('keeps a real zero as 0 %', () => {
    expect(rateText(t, 0)).toBe('0%');
  });

  it('reads null and undefined as "not enough data", never as 0 %', () => {
    expect(rateText(t, null)).toBe('externalSurveys.format.notEnoughData');
    expect(rateText(t, undefined)).toBe('externalSurveys.format.notEnoughData');
  });
});

describe('durationText', () => {
  it('shows a dash when there is no duration', () => {
    expect(durationText(t, null)).toBe('—');
    expect(durationText(t, undefined)).toBe('—');
  });

  it('shows seconds alone under a minute', () => {
    expect(durationText(t, 42)).toBe('externalSurveys.format.seconds|{"s":42}');
    expect(durationText(t, 0)).toBe('externalSurveys.format.seconds|{"s":0}');
  });

  it('splits minutes and seconds, rounding the seconds', () => {
    expect(durationText(t, 125.6)).toBe('externalSurveys.format.minutesSeconds|{"m":2,"s":6}');
    expect(durationText(t, 60)).toBe('externalSurveys.format.minutesSeconds|{"m":1,"s":0}');
  });

  it('never shows a negative time', () => {
    expect(durationText(t, -5)).toBe('externalSurveys.format.seconds|{"s":0}');
  });
});

describe('optionsOf', () => {
  it('pairs each value with its localized label, in order', () => {
    expect(optionsOf(['DRAFT', 'CLOSED'], statusLabel, t)).toEqual([
      { value: 'DRAFT', label: 'externalSurveys.common.status.DRAFT' },
      { value: 'CLOSED', label: 'externalSurveys.common.status.CLOSED' },
    ]);
  });
});
