import type { ReactElement } from 'react';
import { describe, expect, it, vi } from 'vitest';
import type { MockedResponse } from '@apollo/client/testing';
import { MockedProvider } from '@apollo/client/testing/react';
import { GraphQLError } from 'graphql';
import BreakdownTables from '../../../src/pages/app-downloads/BreakdownTables';
import DailyTable from '../../../src/pages/app-downloads/DailyTable';
import SummaryTable from '../../../src/pages/app-downloads/SummaryTable';
import { DOWNLOAD_BREAKDOWN, DOWNLOAD_DAYS, DOWNLOAD_SUMMARY, type DownloadPlatform } from '../../../src/pages/app-downloads/queries';
import { byTestId, mount, queryTestId, waitUntil } from '../../dom';
import { AD, day, fill, iosFigure, observed, period, slice, storeFigure, type DayFixture, type PeriodFixture } from '../../mocks/app-downloads';

vi.mock('@duncit/table', () => import('../../mocks/table'));

const range = { from: '2026-11-01', to: '2026-11-30' };
const withApollo = (ui: ReactElement, mocks: MockedResponse[]) =>
  mount(
    <MockedProvider mockLinkDefaultOptions={{ delay: 0 }} mocks={mocks}>
      {ui}
    </MockedProvider>,
  );
const headers = (root: HTMLElement) => [...byTestId('table-headers', root).querySelectorAll('span')].map((s) => s.textContent);
const rowsIn = (root: ParentNode) => [...root.querySelectorAll<HTMLElement>('[data-testid="table-row"]')];
/** A column's own cell: `:scope >` so the column named `value` is never confused with a cell's inner `cell-value`. */
const cell = (row: HTMLElement, field: string) => row.querySelector(`:scope > [data-testid="cell-${field}"]`)?.textContent;

describe('SummaryTable', () => {
  const summaryMock = (platform: DownloadPlatform | null, periods: PeriodFixture[], lifetime: PeriodFixture): MockedResponse => ({
    request: { query: DOWNLOAD_SUMMARY, variables: { platform } },
    result: { data: { getDownloadSummary: { __typename: 'DownloadSummary', zone: 'Asia/Kolkata', periods, lifetime } } },
  });

  it('lists the presets then lifetime, each store’s figure or why it has none, and the stores’ total', async () => {
    await withApollo(<SummaryTable platform={null} />, [
      summaryMock(
        null,
        [
          period({ key: 'TODAY', store_total: null, stores: [storeFigure({ state: 'NOT_YET_REPORTED', downloads: null, first_time: null }), iosFigure()] }),
          period({ key: 'LAST_7_DAYS', store_total: 60 }),
          period({ key: 'LAST_365_DAYS', store_total: 900 }),
        ],
        period({ key: 'LIFETIME', store_total: 5400, from: '2024-10-01' })
      ),
    ]);
    const table = byTestId('app-downloads-summary');
    await waitUntil(() => expect(rowsIn(table)).toHaveLength(4));

    const rows = rowsIn(table);
    expect(rows.map((row) => cell(row, 'label'))).toEqual([
      AD['analytics.appDownloads.summary.today'],
      AD['analytics.appDownloads.summary.last7'],
      // A period this console has no words for still shows, by its key.
      'LAST_365_DAYS',
      AD['analytics.appDownloads.summary.lifetime'],
    ]);
    expect(cell(rows[0], 'android_downloads')).toBe(AD['analytics.appDownloads.state.notYetReported']);
    expect(cell(rows[0], 'store_total')).toBe('');
    expect(cell(rows[1], 'android_downloads')).toBe('42');
    expect(cell(rows[3], 'store_total')).toBe('5400');
    expect(headers(table)).toContain(AD['analytics.appDownloads.col.storeTotal']);
    expect(headers(table)).toContain(AD['analytics.appDownloads.col.iosRedownloads']);
    expect(table.textContent).toContain(fill('analytics.appDownloads.summary.note', { zone: 'Asia/Kolkata' }));
  });

  it('narrowed to Android, shows no App Store column and no total', async () => {
    await withApollo(<SummaryTable platform="ANDROID" />, [summaryMock('ANDROID', [period({ stores: [storeFigure()] })], period({ key: 'LIFETIME', stores: [storeFigure()] }))]);
    const table = byTestId('app-downloads-summary');
    await waitUntil(() => expect(rowsIn(table)).toHaveLength(2));
    expect(headers(table)).toContain(AD['analytics.appDownloads.col.androidDownloads']);
    expect(headers(table)).not.toContain(AD['analytics.appDownloads.col.iosDownloads']);
    expect(headers(table)).not.toContain(AD['analytics.appDownloads.col.storeTotal']);
  });

  it('says why the read failed, with the zone left blank', async () => {
    await withApollo(<SummaryTable platform={null} />, [
      { request: { query: DOWNLOAD_SUMMARY, variables: { platform: null } }, result: { errors: [new GraphQLError('Not allowed')] } },
    ]);
    const table = byTestId('app-downloads-summary');
    await waitUntil(() => expect(table.querySelector('[role="alert"]')?.textContent).toContain('Not allowed'));
    expect(table.textContent).toContain(fill('analytics.appDownloads.summary.note', { zone: '' }));
    expect(queryTestId('table-empty', table)?.textContent).toBe(AD['analytics.appDownloads.empty']);
  });
});

describe('DailyTable', () => {
  const daysMock = (platform: DownloadPlatform | null, rows: DayFixture[], total = rows.length, delay = 0): MockedResponse => ({
    request: { query: DOWNLOAD_DAYS, variables: { ...range, platform, page: 1, page_size: 100 } },
    result: { data: { getAppDownloads: { __typename: 'DownloadDayPage', zone: 'Asia/Kolkata', total, rows } } },
    delay,
  });

  it('lists each day with each store’s figure, a partial day saying how much it covers', async () => {
    await withApollo(<DailyTable {...range} platform={null} />, [
      daysMock(null, [
        day({ day: '2026-11-30', stores: [storeFigure({ state: 'PARTIAL', downloads: 5, days_reported: 1, days_requested: 2 }), iosFigure({ state: 'NO_HISTORY', downloads: null, first_time: null, redownloads: null })] }),
        day({ day: '2026-11-29', observed: observed({ first_opens: 4 }) }),
      ]),
    ]);
    const table = byTestId('app-downloads-daily');
    await waitUntil(() => expect(rowsIn(table)).toHaveLength(2));
    const [newest, older] = rowsIn(table);
    expect(cell(newest, 'label')).toBe('2026-11-30');
    expect(cell(newest, 'android_downloads')).toBe(fill('analytics.appDownloads.state.partialValue', { value: '5', reported: 1, requested: 2 }));
    expect(cell(newest, 'ios_downloads')).toBe(AD['analytics.appDownloads.state.noHistory']);
    expect(cell(older, 'first_opens')).toBe('4');
    expect(headers(table)[0]).toBe(AD['analytics.appDownloads.col.day']);
    // The day table never adds the stores together.
    expect(headers(table)).not.toContain(AD['analytics.appDownloads.col.storeTotal']);
    expect(table.querySelector('[role="alert"]')).toBeNull();
  });

  it('says only the newest 100 days are shown when the range holds more', async () => {
    await withApollo(<DailyTable {...range} platform="IOS" />, [daysMock('IOS', [day()], 150)]);
    const table = byTestId('app-downloads-daily');
    await waitUntil(() => expect(rowsIn(table)).toHaveLength(1));
    expect(table.querySelector('[role="alert"]')?.textContent).toBe(fill('analytics.appDownloads.daily.truncated', { shown: 100, total: 150 }));
    expect(headers(table)).not.toContain(AD['analytics.appDownloads.col.androidDownloads']);
  });

  it('shows no notice for exactly 100 days', async () => {
    await withApollo(<DailyTable {...range} platform={null} />, [daysMock(null, [day()], 100)]);
    const table = byTestId('app-downloads-daily');
    await waitUntil(() => expect(rowsIn(table)).toHaveLength(1));
    expect(table.querySelector('[role="alert"]')).toBeNull();
  });

  it('says it is loading, then that the range holds nothing', async () => {
    await withApollo(<DailyTable {...range} platform={null} />, [daysMock(null, [], 0, 300)]);
    const table = byTestId('app-downloads-daily');
    await waitUntil(() => expect(queryTestId('table-empty', table)?.textContent).toBe(AD['analytics.appDownloads.loading']));
    await waitUntil(() => expect(queryTestId('table-empty', table)?.textContent).toBe(AD['analytics.appDownloads.empty']));
  });

  it('says why the read failed', async () => {
    await withApollo(<DailyTable {...range} platform={null} />, [
      { request: { query: DOWNLOAD_DAYS, variables: { ...range, platform: null, page: 1, page_size: 100 } }, result: { errors: [new GraphQLError('A range can cover at most a year.')] } },
    ]);
    const table = byTestId('app-downloads-daily');
    await waitUntil(() => expect(table.querySelector('[role="alert"]')?.textContent).toContain('A range can cover at most a year.'));
  });
});

describe('BreakdownTables', () => {
  const breakdownMock = (countries: unknown[], devices: unknown[]): MockedResponse => ({
    request: { query: DOWNLOAD_BREAKDOWN, variables: { ...range, platform: null } },
    result: { data: { getPlatformDownloadBreakdown: { __typename: 'PlatformDownloadBreakdown', countries, devices } } },
  });

  it('says on every line whether the store or Duncit counted it, keeping a source it does not know as sent', async () => {
    await withApollo(<BreakdownTables {...range} platform={null} />, [
      breakdownMock(
        [slice(), slice({ platform: 'IOS', key: 'US', value: 40 })],
        [slice({ key: 'PHONE', value: 90 }), slice({ platform: 'IOS', source: 'OBSERVED', key: 'TABLET', value: 12 }), slice({ source: 'PARTNER', key: 'TV', value: 3 })]
      ),
    ]);
    const [countries, devices] = [...byTestId('app-downloads-breakdown').querySelectorAll<HTMLElement>('[data-testid="duncit-table"]')];
    await waitUntil(() => expect(rowsIn(devices)).toHaveLength(3));
    await waitUntil(() => expect(rowsIn(countries)).toHaveLength(2));

    const countryRows = rowsIn(countries);
    expect(countryRows.map((row) => [cell(row, 'platform'), cell(row, 'source'), cell(row, 'key'), cell(row, 'value')])).toEqual([
      [AD['analytics.appDownloads.platform.android'], AD['analytics.appDownloads.breakdown.sourceStore'], 'IN', '120'],
      [AD['analytics.appDownloads.platform.ios'], AD['analytics.appDownloads.breakdown.sourceStore'], 'US', '40'],
    ]);
    const deviceSources = rowsIn(devices).map((row) => [cell(row, 'key'), cell(row, 'source')]);
    expect(deviceSources).toEqual([
      ['PHONE', AD['analytics.appDownloads.breakdown.sourceStore']],
      ['TABLET', AD['analytics.appDownloads.breakdown.sourceObserved']],
      ['TV', 'PARTNER'],
    ]);
    expect(byTestId('app-downloads-breakdown').textContent).toContain(AD['analytics.appDownloads.breakdown.countries']);
    expect(byTestId('app-downloads-breakdown').textContent).toContain(AD['analytics.appDownloads.breakdown.devices']);
  });

  it('says there is nothing for the range in both tables', async () => {
    await withApollo(<BreakdownTables {...range} platform={null} />, [breakdownMock([], [])]);
    await waitUntil(() =>
      expect([...document.querySelectorAll('[data-testid="table-empty"]')].map((e) => e.textContent)).toEqual([
        AD['analytics.appDownloads.empty'],
        AD['analytics.appDownloads.empty'],
      ])
    );
  });

  it('says why the read failed', async () => {
    await withApollo(<BreakdownTables {...range} platform={null} />, [
      { request: { query: DOWNLOAD_BREAKDOWN, variables: { ...range, platform: null } }, result: { errors: [new GraphQLError('Store data unavailable')] } },
    ]);
    await waitUntil(() => expect(byTestId('app-downloads-breakdown').querySelector('[role="alert"]')?.textContent).toContain('Store data unavailable'));
  });
});
