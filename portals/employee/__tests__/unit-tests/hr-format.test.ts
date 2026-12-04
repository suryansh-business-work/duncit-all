import { describe, expect, it } from 'vitest';
import { dayCount, dayRange, type Translate } from '../../src/lib/hr-format';

/** A stand-in translator that shows which key was asked for and with what. */
const t = ((key: string, options?: { vars?: Record<string, unknown> }) =>
  options?.vars ? `${key} ${JSON.stringify(options.vars)}` : key) as Translate;

describe('dayCount', () => {
  it('names half a day, one day and several days differently', () => {
    expect(dayCount(t, 0.5)).toBe('employeeSelf.common.halfDay');
    expect(dayCount(t, 1)).toBe('employeeSelf.common.oneDay');
    expect(dayCount(t, 3)).toBe('employeeSelf.common.days {"count":3}');
    expect(dayCount(t, 1.5)).toBe('employeeSelf.common.days {"count":1.5}');
  });
});

describe('dayRange', () => {
  it('shows one day once, and a run as a range of two days', () => {
    expect(dayRange(t, '2026-12-12', '2026-12-12')).not.toContain('employeeSelf.common.range');
    const run = dayRange(t, '2026-12-12', '2026-12-14');
    expect(run).toContain('employeeSelf.common.range');
    expect(run).toContain(dayRange(t, '2026-12-12', '2026-12-12'));
    expect(run).toContain(dayRange(t, '2026-12-14', '2026-12-14'));
  });
});
