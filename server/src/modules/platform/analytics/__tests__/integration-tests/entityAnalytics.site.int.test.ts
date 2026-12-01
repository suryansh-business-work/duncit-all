/**
 * The Google Analytics page reports on one website at a time: which one, and
 * that a goal set on a tile never judges a website it was not set for.
 */
jest.mock('../../entity/googleAnalytics.analytics', () => ({ googleAnalyticsAnalytics: jest.fn() }));
jest.mock('../../entity/openaiCosts.analytics', () => ({ openaiCostAnalytics: jest.fn() }));

import { entityAnalyticsService } from '../../entity/entityAnalytics.service';
import { googleAnalyticsAnalytics } from '../../entity/googleAnalytics.analytics';
import { openaiCostAnalytics } from '../../entity/openaiCosts.analytics';
import { kpi } from '../../entity/shapes';
import { analyticsTargetService } from '../../goals/analyticsTarget.service';

const board = (key: string) => ({ kpis: [kpi(key, 120, 100)], trends: [], breakdowns: [], leaderboard: null });

beforeEach(() => {
  (googleAnalyticsAnalytics as jest.Mock).mockResolvedValue(board('ga_users'));
  (openaiCostAnalytics as jest.Mock).mockResolvedValue(board('oai_cost_requests'));
});

describe('entityAnalytics for one website', () => {
  it('reports on the website asked for, and says which one it is', async () => {
    const { period } = await entityAnalyticsService.load('GOOGLE_ANALYTICS', { days: 30, site: 'ECOMM' });
    expect(period.site).toBe('ECOMM');
    expect((googleAnalyticsAnalytics as jest.Mock).mock.calls[0][0]).toMatchObject({ site: 'ECOMM', days: 30 });
  });

  it('reports on the main website when none is named, as a mail or an alert does', async () => {
    expect((await entityAnalyticsService.load('GOOGLE_ANALYTICS', { days: 7 })).period.site).toBe('MAIN');
  });

  it('never claims a website on a page that has none', async () => {
    const { period } = await entityAnalyticsService.load('OPENAI_COSTS', { days: 30, site: 'ADS' });
    expect(period.site).toBeNull();
    expect((openaiCostAnalytics as jest.Mock).mock.calls[0][0].site).toBeNull();
  });

  it('holds no goal against a website’s tile, and keeps goals everywhere else', async () => {
    await analyticsTargetService.set('GOOGLE_ANALYTICS', 'ga_users', 500, 'u1');
    await analyticsTargetService.set('OPENAI_COSTS', 'oai_cost_requests', 500, 'u1');
    const [site] = (await entityAnalyticsService.load('GOOGLE_ANALYTICS', { days: 30, site: 'MAIN' })).kpis;
    expect(site).toMatchObject({ target: null, target_goal: null });
    const [cost] = (await entityAnalyticsService.load('OPENAI_COSTS', { days: 30 })).kpis;
    expect(cost).toMatchObject({ target: 500, target_goal: 500 });
  });
});
