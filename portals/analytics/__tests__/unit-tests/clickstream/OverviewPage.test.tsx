import { describe, expect, it, vi } from 'vitest';
import type { MockedResponse } from '@apollo/client/testing';
import ClickstreamOverviewPage from '../../../src/pages/clickstream/overview/OverviewPage';
import { CLICKSTREAM_OVERVIEW, CLICKSTREAM_STORAGE_TOTAL, CLICKSTREAM_TRACKING_HEALTH } from '../../../src/pages/clickstream/overview/queries';
import { byTestId, click, queryTestId, waitUntil } from '../../dom';
import { accessMock, copy, gqlError, mountWith } from '../../mocks/clickstream';

vi.mock('@duncit/table', () => import('../../mocks/table'));

const overview: MockedResponse = {
  request: { query: CLICKSTREAM_OVERVIEW, variables: () => true },
  maxUsageCount: Number.POSITIVE_INFINITY,
  result: {
    data: {
      getClickstreamOverview: {
        __typename: 'ClickstreamOverview',
        period: { __typename: 'ClickstreamPeriod', from: '2026-11-02', to: '2026-12-02', granularity: 'DAY' },
        total_events: 48210,
        active_users: 1320,
        total_sessions: 5400,
        avg_session_duration_ms: 125_000,
        platform_distribution: [
          { __typename: 'ClickstreamCount', key: 'android', count: 3000 },
          { __typename: 'ClickstreamCount', key: 'crm_android', count: 40 },
        ],
        top_screens: [{ __typename: 'ClickstreamCount', key: 'PodDetails', count: 900 }],
        top_components: [{ __typename: 'ClickstreamCount', key: 'book-button', count: 400 }],
        converted_members: 210,
        conversion_rate: 0.159,
        drop_off_rate: 0.31,
        frustration_events: 77,
      },
    },
  },
};

const storage: MockedResponse = {
  request: { query: CLICKSTREAM_STORAGE_TOTAL },
  maxUsageCount: Number.POSITIVE_INFINITY,
  result: { data: { getClickstreamStorage: { __typename: 'ClickstreamStorage', total_bytes: 5 * 1024 * 1024 * 1024, usage_share: 0.42 } } },
};

const health: MockedResponse = {
  request: { query: CLICKSTREAM_TRACKING_HEALTH, variables: { days: 1 } },
  result: {
    data: {
      getClickstreamTrackingHealth: {
        __typename: 'ClickstreamTrackingHealth',
        days: 1,
        config_version: 14,
        killed: true,
        throttle: 'WARNING',
        platforms: [
          {
            __typename: 'ClickstreamHealthPlatform',
            platform: 'ios',
            status: 'QUIET',
            enabled: true,
            last_event_at: null,
            batches: 0,
            received: 0,
            stored: 0,
            bytes: 0,
            dropped: [{ __typename: 'ClickstreamCount', key: 'SAMPLED_OUT', count: 12 }],
          },
        ],
        versions_last_24h: [],
      },
    },
  },
};

const VIEW = accessMock(['clickstream.analytics.global.view']);

describe('Clickstream › Overview', () => {
  it('shows the period’s headline numbers, the stored total and the distributions', async () => {
    await mountWith(<ClickstreamOverviewPage />, [VIEW, overview, storage], '/clickstream/overview');
    await waitUntil(() => expect(queryTestId('clickstream-overview-kpis')).not.toBeNull());
    expect(byTestId('clickstream-overview-kpis-events').textContent).toContain('48,210');
    expect(byTestId('clickstream-overview-kpis-conversion').textContent).toContain('15.9%');
    expect(byTestId('clickstream-overview-kpis-conversion').textContent).toContain(copy('analytics.clickstream.kpi.converted', { count: '210' }));
    await waitUntil(() => expect(byTestId('clickstream-overview-kpis-storage').textContent).toContain(copy('analytics.clickstream.kpi.quotaUsed', { share: '42%' })));
    expect(document.body.textContent).toContain(copy('analytics.clickstream.platform.crmAndroid'));
    expect(document.body.textContent).toContain('PodDetails');
  });

  it('reports a failed read with a retry', async () => {
    const failing: MockedResponse = { request: { query: CLICKSTREAM_OVERVIEW, variables: () => true }, result: { errors: [gqlError('Analytics database timed out', 'INTERNAL')] } };
    await mountWith(<ClickstreamOverviewPage />, [VIEW, failing, storage], '/clickstream/overview');
    await waitUntil(() => expect(queryTestId('clickstream-overview-error')).not.toBeNull());
    expect(byTestId('clickstream-overview-error').textContent).toContain('Analytics database timed out');
  });

  it('shows tracking health: the kill switch, the throttle, and why a quiet platform dropped events', async () => {
    await mountWith(<ClickstreamOverviewPage />, [VIEW, overview, storage, health], '/clickstream/overview?selectedtab=health');
    await waitUntil(() => expect(queryTestId('clickstream-health')).not.toBeNull());
    expect(queryTestId('clickstream-health-killed')).not.toBeNull();
    expect(byTestId('clickstream-health').textContent).toContain(copy('analytics.clickstream.health.throttled', { level: 'WARNING' }));
    expect(byTestId('clickstream-health').textContent).toContain(copy('analytics.clickstream.health.statusQuiet'));
    expect(byTestId('clickstream-health').textContent).toContain('SAMPLED_OUT: 12');
  });

  it('shows nothing but the no-access note to someone without the global view', async () => {
    await mountWith(<ClickstreamOverviewPage />, [accessMock(['clickstream.heatmaps.view'])], '/clickstream/overview');
    await waitUntil(() => expect(queryTestId('clickstream-overview-page-no-access')).not.toBeNull());
    expect(queryTestId('clickstream-overview-kpis')).toBeNull();
  });

  it('switches between its tabs', async () => {
    await mountWith(<ClickstreamOverviewPage />, [VIEW, overview, storage, health], '/clickstream/overview');
    await waitUntil(() => expect(queryTestId('clickstream-overview-page-tab-health')).not.toBeNull());
    await click(byTestId('clickstream-overview-page-tab-health'));
    await waitUntil(() => expect(queryTestId('clickstream-health')).not.toBeNull());
  });
});
