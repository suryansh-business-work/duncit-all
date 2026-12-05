import type { ReactNode } from 'react';
import { describe, expect, it, vi } from 'vitest';
import type { MockedResponse } from '@apollo/client/testing';
import { MockedProvider } from '@apollo/client/testing/react';
import { MemoryRouter } from 'react-router';
import { GraphQLError } from 'graphql';
import AppDownloadsPage from '../../../src/pages/app-downloads/AppDownloadsPage';
import DownloadSections from '../../../src/pages/app-downloads/DownloadSections';
import { DOWNLOAD_STATUS } from '../../../src/pages/app-downloads/queries';
import { initialPeriod, type PeriodState } from '../../../src/pages/entity-analytics/period-state';
import type { AnalyticsPageSpec } from '../../../src/pages/entity-analytics/pages';
import { byTestId, click, mount, queryTestId, waitUntil } from '../../dom';
import { COPY } from '../../mocks/analytics';
import { AD, downloadStatusMock, integrationStatus, storeIntegration, unconfiguredIos } from '../../mocks/app-downloads';

// The dashboard itself is EntityAnalyticsPage's subject; this page owns what it puts around it.
vi.mock('../../../src/pages/entity-analytics/EntityAnalyticsPage', () => ({
  default: ({
    page,
    intro,
    actions,
    footer,
  }: Readonly<{ page: AnalyticsPageSpec; intro: ReactNode; actions: ReactNode; footer: (p: PeriodState) => ReactNode }>) => (
    <div data-testid="dashboard" data-entity={page.entity} data-dashboard={page.dashboardId}>
      {intro}
      {actions}
      {footer({ ...initialPeriod(), range: { from: '2026-11-01', to: '2026-11-20' } })}
    </div>
  ),
}));
// Each section reads its own query and has its own suite; here each says what it was handed.
type SectionProps = Readonly<{ from?: string; to?: string; platform?: string | null; store?: string | null }>;
const { section } = vi.hoisted(() => ({
  section: (id: string) => ({
    default: ({ from, to, platform, store }: SectionProps) => (
      <div data-testid={id} data-range={from === undefined ? '' : `${from}..${to}`} data-platform={platform ?? 'BOTH'} data-store={store ?? 'BOTH'} />
    ),
  }),
}));
vi.mock('../../../src/pages/app-downloads/SummaryTable', () => section('summary'));
vi.mock('../../../src/pages/app-downloads/ConversionPanel', () => section('conversion'));
vi.mock('../../../src/pages/app-downloads/DailyTable', () => section('daily'));
vi.mock('../../../src/pages/app-downloads/BreakdownTables', () => section('breakdown'));
vi.mock('../../../src/pages/app-insights/SyncLogTable', () => section('sync-log'));

const renderAt = (url: string, mocks: MockedResponse[]) =>
  mount(
    <MemoryRouter initialEntries={[url]}>
      <MockedProvider mockLinkDefaultOptions={{ delay: 0 }} mocks={mocks}>
        <AppDownloadsPage />
      </MockedProvider>
    </MemoryRouter>,
  );

const statusError = (message: string): MockedResponse => ({ request: { query: DOWNLOAD_STATUS }, result: { errors: [new GraphQLError(message)] } });
const selectedPlatform = () => {
  const input = byTestId('app-downloads-platform');
  if (!(input instanceof HTMLInputElement)) throw new Error('the platform select has no input');
  return input.value;
};
const retryButton = () => [...document.querySelectorAll('button')].find((b) => b.textContent === COPY['analytics.page.retry']);

describe('DownloadSections', () => {
  it('lays out the presets, conversion, days, breakdowns and both stores’ sync log for the range and platform', async () => {
    await mount(<DownloadSections from="2026-11-01" to="2026-11-20" platform="ANDROID" />);
    const ids = [...byTestId('app-downloads-sections').children].map((child) => child.getAttribute('data-testid'));
    expect(ids).toEqual(['summary', 'conversion', 'daily', 'breakdown', 'sync-log']);
    // The presets are fixed periods: they take the platform, not the range.
    expect(byTestId('summary').dataset.range).toBe('');
    expect(byTestId('summary').dataset.platform).toBe('ANDROID');
    for (const id of ['conversion', 'daily', 'breakdown']) {
      expect(byTestId(id).dataset.range).toBe('2026-11-01..2026-11-20');
      expect(byTestId(id).dataset.platform).toBe('ANDROID');
    }
    expect(byTestId('sync-log').dataset.store).toBe('BOTH');
  });
});

describe('AppDownloadsPage', () => {
  it('opens the App Downloads dashboard with both stores’ health on top, and the sections for the period and the URL’s platform', async () => {
    await renderAt('/app-downloads?platform=IOS', [downloadStatusMock(integrationStatus())]);
    await waitUntil(() => expect(queryTestId('app-downloads-health')).not.toBeNull());

    expect(byTestId('dashboard').dataset.entity).toBe('APP_DOWNLOADS');
    expect(byTestId('dashboard').dataset.dashboard).toBe('analytics.appDownloads');
    expect(queryTestId('app-downloads-health-android')).not.toBeNull();
    expect(queryTestId('app-downloads-health-ios')).not.toBeNull();
    expect(byTestId('daily').dataset.range).toBe('2026-11-01..2026-11-20');
    expect(byTestId('daily').dataset.platform).toBe('IOS');
    expect(byTestId('summary').dataset.platform).toBe('IOS');
    expect(selectedPlatform()).toBe('IOS');
    expect(byTestId('app-downloads-sync').hasAttribute('disabled')).toBe(false);
    expect(byTestId('dashboard').querySelector('[role="alert"]')).toBeNull();
  });

  it('narrows nothing when the URL names no platform', async () => {
    await renderAt('/app-downloads', [downloadStatusMock(integrationStatus())]);
    await waitUntil(() => expect(queryTestId('app-downloads-health')).not.toBeNull());
    expect(byTestId('daily').dataset.platform).toBe('BOTH');
  });

  it('holds Sync now and Backfill history while a store is syncing', async () => {
    await renderAt('/app-downloads', [downloadStatusMock(integrationStatus([storeIntegration({ status: 'SYNCING' }), unconfiguredIos()]))]);
    await waitUntil(() => expect(queryTestId('app-downloads-health')).not.toBeNull());
    expect(byTestId('app-downloads-sync').hasAttribute('disabled')).toBe(true);
    expect(byTestId('app-downloads-backfill').hasAttribute('disabled')).toBe(true);
  });

  it('says the stores’ status could not be read, and Retry reads it again', async () => {
    await renderAt('/app-downloads', [statusError('Not allowed'), downloadStatusMock(integrationStatus())]);
    await waitUntil(() => expect(byTestId('dashboard').textContent).toContain(AD['analytics.appDownloads.statusFailed']));
    expect(byTestId('dashboard').textContent).toContain('Not allowed');
    expect(queryTestId('app-downloads-health')).toBeNull();

    const retry = retryButton();
    if (!retry) throw new Error('no Retry button');
    await click(retry);
    await waitUntil(() => expect(queryTestId('app-downloads-health')).not.toBeNull());
    expect(byTestId('dashboard').textContent).not.toContain(AD['analytics.appDownloads.statusFailed']);
  });

  it('keeps the error in view when Retry fails too', async () => {
    await renderAt('/app-downloads', [statusError('Not allowed'), statusError('Still not allowed')]);
    await waitUntil(() => expect(byTestId('dashboard').textContent).toContain('Not allowed'));
    const retry = retryButton();
    if (!retry) throw new Error('no Retry button');
    await click(retry);
    await waitUntil(() => expect(byTestId('dashboard').textContent).toContain('Still not allowed'));
    expect(byTestId('dashboard').textContent).toContain(AD['analytics.appDownloads.statusFailed']);
    expect(queryTestId('app-downloads-health')).toBeNull();
  });
});
