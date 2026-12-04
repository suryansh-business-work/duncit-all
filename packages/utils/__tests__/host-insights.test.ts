/**
 * The Host Studio chart data. A host reads these numbers beside the money the
 * settlement pays out, so mWeb and the app have to produce identical series —
 * which is why the helpers moved here from two near-identical copies.
 *
 * `now` is injected everywhere a window is computed, so a suite run on 31
 * December does not disagree with one run on 1 January.
 */
import { describe, expect, it } from 'vitest';

import {
  allZero,
  buildEarningsBars,
  buildParticipantTrend,
  buildPodsOverTime,
  buildStatusSlices,
  compactAmount,
  DEFAULT_HOST_CHART_RANGE,
  hostRangeMeta,
  hostRangeOptions,
  insightSummaryItems,
  integerAxis,
  statusShares,
  summarizeSeries,
  type StatusPalette,
} from '../src';

/** Hands back the key with its vars applied, so a wrong key fails loudly. */
const t = (key: string, options?: { vars?: Record<string, string | number> }) => {
  const vars = options?.vars ?? {};
  return Object.entries(vars).reduce<string>(
    (acc, [name, value]) => acc.replaceAll(`{${name}}`, String(value)),
    key,
  );
};

/** The same four tokens both surfaces pass in from @duncit/auth-tokens. */
const palette: StatusPalette = {
  warning: '#f59e0b',
  success: '#22c55e',
  info: '#3b82f6',
  error: '#ef4444',
};

const NOW = new Date(2026, 7, 27); // 27 Aug 2026 — local time, as the charts bucket

const monthsBefore = (m: number) => new Date(2026, 7 - m, 15).toISOString();

describe('DEFAULT_HOST_CHART_RANGE', () => {
  it('opens on the past six months', () => {
    expect(DEFAULT_HOST_CHART_RANGE).toBe('PAST_6_MONTHS');
  });
});

describe('hostRangeOptions', () => {
  it('offers "All" only once the host has a pod — an empty history has no range', () => {
    expect(hostRangeOptions(false, t, NOW).some(([value]) => value === 'ALL')).toBe(false);
    expect(hostRangeOptions(true, t, NOW)[0]?.[0]).toBe('ALL');
  });

  it('names the two year windows with real years', () => {
    const labels = Object.fromEntries(hostRangeOptions(false, t, NOW));
    expect(labels.LAST_YEAR).toBe('mweb.hostDashboard.insights.rangeLastYear');
    expect(labels.CURRENT_YEAR).toBe('mweb.hostDashboard.insights.rangeCurrentYear');
  });

  it('lists every range exactly once', () => {
    const values = hostRangeOptions(true, t, NOW).map(([value]) => value);
    expect(values).toEqual(['ALL', 'LAST_YEAR', 'CURRENT_YEAR', 'PAST_6_MONTHS', 'PAST_3_MONTHS']);
  });
});

describe('hostRangeMeta', () => {
  it('titles each range through the catalogue rather than a literal', () => {
    expect(hostRangeMeta('PAST_3_MONTHS', t, NOW).title).toBe(
      'mweb.hostDashboard.insights.titlePast3',
    );
    expect(hostRangeMeta('PAST_6_MONTHS', t, NOW).title).toBe(
      'mweb.hostDashboard.insights.titlePast6',
    );
    expect(hostRangeMeta('ALL', t, NOW).title).toBe('mweb.hostDashboard.insights.titleAll');
  });

  it('interpolates the year for the two year windows', () => {
    const current = hostRangeMeta('CURRENT_YEAR', (key, o) => `${key}:${o?.vars?.year}`, NOW);
    const last = hostRangeMeta('LAST_YEAR', (key, o) => `${key}:${o?.vars?.year}`, NOW);
    expect(current.title).toBe('mweb.hostDashboard.insights.titleYear:2026');
    expect(last.title).toBe('mweb.hostDashboard.insights.titleYear:2025');
    expect(current.description).toBe('mweb.hostDashboard.insights.descYear:2026');
  });

  it('carries a description for every range', () => {
    for (const range of ['ALL', 'LAST_YEAR', 'CURRENT_YEAR', 'PAST_6_MONTHS', 'PAST_3_MONTHS'] as const) {
      expect(hostRangeMeta(range, t, NOW).description, range).toBeTruthy();
    }
  });
});

describe('buildPodsOverTime', () => {
  it('buckets by month and keeps empty months at zero', () => {
    const series = buildPodsOverTime([monthsBefore(0), monthsBefore(0), monthsBefore(2)], 'PAST_6_MONTHS', NOW);
    expect(series).toHaveLength(6);
    expect(series.at(-1)?.value).toBe(2);
    expect(series.at(-3)?.value).toBe(1);
    expect(series.at(-2)?.value).toBe(0);
  });

  it('spans three months for the short window', () => {
    expect(buildPodsOverTime([monthsBefore(0)], 'PAST_3_MONTHS', NOW)).toHaveLength(3);
  });

  it('spans the whole calendar year for either year window', () => {
    expect(buildPodsOverTime([monthsBefore(0)], 'CURRENT_YEAR', NOW)).toHaveLength(12);
    expect(buildPodsOverTime([monthsBefore(0)], 'LAST_YEAR', NOW)).toHaveLength(12);
  });

  it('runs ALL from the host’s first pod to today', () => {
    const series = buildPodsOverTime([monthsBefore(2), monthsBefore(0)], 'ALL', NOW);
    expect(series).toHaveLength(3);
    expect(series[0]?.value).toBe(1);
  });

  it('returns nothing for ALL when there are no pods — the caller shows the empty state', () => {
    expect(buildPodsOverTime([], 'ALL', NOW)).toEqual([]);
  });

  it('ignores nulls and unparseable dates rather than charting NaN', () => {
    const series = buildPodsOverTime([null, undefined, 'not-a-date', monthsBefore(0)], 'PAST_3_MONTHS', NOW);
    expect(series.at(-1)?.value).toBe(1);
  });
});

describe('buildParticipantTrend', () => {
  const pod = (iso: string, attendees: number, hosts = 1) => ({
    pod_date_time: iso,
    pod_attendees: Array.from({ length: attendees }, (_, i) => `u${i}`),
    pod_hosts_id: Array.from({ length: hosts }, (_, i) => `h${i}`),
  });

  it('counts seats minus the host(s) — the basis the settlement is priced on', () => {
    const trend = buildParticipantTrend([pod(monthsBefore(0), 5)]);
    expect(trend[0]?.value).toBe(4);
  });

  it('never goes below zero when a pod holds only its hosts', () => {
    expect(buildParticipantTrend([pod(monthsBefore(0), 1, 2)])[0]?.value).toBe(0);
  });

  it('sorts by pod date without mutating the caller’s array', () => {
    const input = [pod(monthsBefore(0), 3), pod(monthsBefore(2), 5)];
    const first = input[0];
    const trend = buildParticipantTrend(input);
    expect(trend[0]?.value).toBe(4);
    expect(input[0]).toBe(first);
  });

  it('drops pods with no date or an unparseable one', () => {
    expect(buildParticipantTrend([{ pod_date_time: null }, { pod_date_time: 'nope' }])).toEqual([]);
  });

  it('treats a missing host list as no hosts to subtract', () => {
    expect(buildParticipantTrend([{ pod_date_time: monthsBefore(0), pod_attendees: ['a', 'b'] }])[0]?.value).toBe(2);
  });
});

describe('buildStatusSlices', () => {
  const counts = { upcoming: 3, ongoing: 1, completed: 8, cancelled: 2 };

  it('maps each state onto the injected palette, in donut order', () => {
    expect(buildStatusSlices(counts, palette, t)).toEqual([
      { label: 'mweb.hostDashboard.insights.statusUpcoming', value: 3, color: '#f59e0b' },
      { label: 'mweb.hostDashboard.insights.statusOngoing', value: 1, color: '#22c55e' },
      { label: 'mweb.hostDashboard.insights.statusCompleted', value: 8, color: '#3b82f6' },
      { label: 'mweb.hostDashboard.insights.statusCancelled', value: 2, color: '#ef4444' },
    ]);
  });

  it('takes the palette from the caller, so the two surfaces cannot drift on colour', () => {
    const other = { warning: '#000', success: '#111', info: '#222', error: '#333' };
    expect(buildStatusSlices(counts, other, t).map((s) => s.color)).toEqual([
      '#000',
      '#111',
      '#222',
      '#333',
    ]);
  });
});

describe('buildEarningsBars', () => {
  it('labels each bucket by short month name', () => {
    expect(
      buildEarningsBars([
        { month: '2026-08', total: 4200 },
        { month: '2026-09', total: 0 },
      ]),
    ).toEqual([
      { label: 'Aug', value: 4200 },
      { label: 'Sep', value: 0 },
    ]);
  });

  it('survives a malformed bucket rather than charting NaN', () => {
    expect(buildEarningsBars([{ month: 'nonsense', total: 10 }])[0]?.value).toBe(10);
  });
});

describe('allZero', () => {
  it('is what drives the empty state', () => {
    expect(allZero([{ value: 0 }, { value: 0 }])).toBe(true);
    expect(allZero([{ value: 0 }, { value: 1 }])).toBe(false);
    expect(allZero([])).toBe(true);
  });
});

describe('summarizeSeries', () => {
  it('gives the total, the mean per point and the highest point', () => {
    expect(
      summarizeSeries([
        { label: 'Jun', value: 2 },
        { label: 'Jul', value: 5 },
        { label: 'Aug', value: 2 },
      ]),
    ).toEqual({ total: 9, average: 3, peak: { label: 'Jul', value: 5 } });
  });

  it('keeps the first month when two tie for the peak', () => {
    const tie = [
      { label: 'Jun', value: 4 },
      { label: 'Jul', value: 4 },
    ];
    expect(summarizeSeries(tie).peak?.label).toBe('Jun');
  });

  it('has no peak for an all-zero or empty series, and never divides by zero', () => {
    expect(summarizeSeries([{ label: 'Jun', value: 0 }])).toEqual({
      total: 0,
      average: 0,
      peak: null,
    });
    expect(summarizeSeries([])).toEqual({ total: 0, average: 0, peak: null });
  });
});

describe('statusShares', () => {
  const slice = (value: number) => ({ label: `s${value}`, value, color: palette.info });

  it('adds up to exactly 100 where plain rounding would give 99', () => {
    const { total, shares } = statusShares([slice(1), slice(1), slice(1)]);
    expect(total).toBe(3);
    expect(shares.map((s) => s.percent).reduce((a, b) => a + b, 0)).toBe(100);
    expect(shares.map((s) => s.percent).sort()).toEqual([33, 33, 34]);
  });

  it('hands the spare points to the slices that lost most to rounding', () => {
    // 2/7 = 28.57, 2/7 = 28.57, 3/7 = 42.86 → floors 28 + 28 + 42 = 98; the .86
    // remainder wins one spare point, the first .57 (stable order) the other.
    const { shares } = statusShares(
      [slice(2), slice(2), slice(3)].map((s, i) => ({ ...s, label: `s${i}` })),
    );
    expect(shares.map((s) => s.percent)).toEqual([29, 28, 43]);
  });

  it('keeps exact shares untouched and carries label and colour through', () => {
    const { shares } = statusShares([
      { label: 'Upcoming', value: 1, color: palette.warning },
      { label: 'Completed', value: 3, color: palette.info },
      { label: 'Cancelled', value: 0, color: palette.error },
    ]);
    expect(shares).toEqual([
      { label: 'Upcoming', value: 1, color: palette.warning, percent: 25 },
      { label: 'Completed', value: 3, color: palette.info, percent: 75 },
      { label: 'Cancelled', value: 0, color: palette.error, percent: 0 },
    ]);
  });

  it('reports 0% everywhere for a host with no pods', () => {
    const { total, shares } = statusShares([slice(0), slice(0)]);
    expect(total).toBe(0);
    expect(shares.every((s) => s.percent === 0)).toBe(true);
  });
});

describe('integerAxis', () => {
  it('never labels the axis with a fraction of a pod', () => {
    expect(integerAxis(3)).toEqual({ maxValue: 4, stepValue: 1, sections: 4 });
    expect(integerAxis(9)).toEqual({ maxValue: 12, stepValue: 3, sections: 4 });
  });

  it('keeps a step of at least 1 for an empty or negative max', () => {
    expect(integerAxis(0)).toEqual({ maxValue: 4, stepValue: 1, sections: 4 });
    expect(integerAxis(-5)).toEqual({ maxValue: 4, stepValue: 1, sections: 4 });
  });

  it('honours a custom number of sections', () => {
    expect(integerAxis(10, 5)).toEqual({ maxValue: 10, stepValue: 2, sections: 5 });
  });
});

describe('compactAmount', () => {
  it('shortens amounts in Indian units', () => {
    expect(compactAmount(950)).toBe('950');
    expect(compactAmount(1234)).toBe('1.2k');
    expect(compactAmount(2000)).toBe('2k');
    expect(compactAmount(345000)).toBe('3.5L');
    expect(compactAmount(11000000)).toBe('1.1Cr');
  });

  it('rounds small amounts to whole units and keeps the sign', () => {
    expect(compactAmount(99.6)).toBe('100');
    expect(compactAmount(-1500)).toBe('-1.5k');
  });

  it('treats a non-number as 0 rather than printing NaN', () => {
    expect(compactAmount(Number.NaN)).toBe('0');
    expect(compactAmount(Number.POSITIVE_INFINITY)).toBe('0');
  });
});

describe('insightSummaryItems', () => {
  const months = [
    { label: 'Jun', value: 1 },
    { label: 'Jul', value: 4 },
    { label: 'Aug', value: 2 },
  ];

  it('words the pods chips with the pods keys and plain counts', () => {
    expect(insightSummaryItems(months, 'pods', t)).toEqual([
      { label: 'mweb.hostDashboard.insights.statTotalPods', value: '7' },
      { label: 'mweb.hostDashboard.insights.statAvgMonth', value: '2.3' },
      { label: 'mweb.hostDashboard.insights.statBusiestMonth', value: 'Jul · 4' },
    ]);
  });

  it('formats earnings as money with the given symbol, the best month compact', () => {
    const earnings = [
      { label: 'Jul', value: 12000 },
      { label: 'Aug', value: 3000 },
    ];
    expect(insightSummaryItems(earnings, 'earnings', t, '₹')).toEqual([
      { label: 'mweb.hostDashboard.insights.statTotalEarned', value: '₹15,000' },
      { label: 'mweb.hostDashboard.insights.statAvgMonth', value: '₹7,500' },
      { label: 'mweb.hostDashboard.insights.statBestMonth', value: 'Jul · ₹12k' },
    ]);
  });

  it('words the guest chips per pod', () => {
    const labels = insightSummaryItems(months, 'guests', t).map((i) => i.label);
    expect(labels).toEqual([
      'mweb.hostDashboard.insights.statTotalGuests',
      'mweb.hostDashboard.insights.statAvgPod',
      'mweb.hostDashboard.insights.statBiggestPod',
    ]);
  });

  it('shows a dash for the best point when there is none', () => {
    expect(insightSummaryItems([], 'pods', t)[2]?.value).toBe('-');
  });
});
