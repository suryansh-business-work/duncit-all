import { describe, expect, it } from 'vitest';
import { barValueLabel, countAxis, moneyTooltip, shareTooltip } from '../chart-format';

describe('countAxis', () => {
  it('rounds the top of the axis up to whole steps', () => {
    expect(countAxis([{ value: 1 }, { value: 3 }])).toEqual([{ min: 0, max: 4, tickMinStep: 1 }]);
    expect(countAxis([{ value: 9 }])).toEqual([{ min: 0, max: 12, tickMinStep: 1 }]);
  });

  it('still draws a 0–4 axis for an empty series', () => {
    expect(countAxis([])).toEqual([{ min: 0, max: 4, tickMinStep: 1 }]);
  });
});

describe('moneyTooltip', () => {
  it('prefixes the server currency to a compact amount', () => {
    expect(moneyTooltip('₹')(12500)).toBe('₹12.5k');
    expect(moneyTooltip('$')(80)).toBe('$80');
  });

  it('reads a missing value as 0', () => {
    expect(moneyTooltip('₹')(null)).toBe('₹0');
  });
});

describe('barValueLabel', () => {
  it('prints the compact amount over a bar with money in it', () => {
    expect(barValueLabel({ value: 2400 })).toBe('2.4k');
  });

  it('prints nothing over an empty or missing month', () => {
    expect(barValueLabel({ value: 0 })).toBeNull();
    expect(barValueLabel({ value: null })).toBeNull();
  });
});

describe('shareTooltip', () => {
  const shares = [
    { label: 'Upcoming', value: 1, color: '#000', percent: 34 },
    { label: 'Ongoing', value: 1, color: '#111', percent: 33 },
  ];
  const format = (count: number, percent: number) => `${count} · ${percent}%`;

  it('uses the slice index, so equal counts keep their own rounded share', () => {
    expect(shareTooltip(shares, format)({ value: 1 }, { dataIndex: 0 })).toBe('1 · 34%');
    expect(shareTooltip(shares, format)({ value: 1 }, { dataIndex: 1 })).toBe('1 · 33%');
  });

  it('falls back to 0% for an index the legend does not have', () => {
    expect(shareTooltip(shares, format)({ value: 5 }, { dataIndex: 9 })).toBe('5 · 0%');
  });
});
