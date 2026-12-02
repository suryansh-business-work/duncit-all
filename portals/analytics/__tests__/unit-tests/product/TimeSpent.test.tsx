import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { MockedResponse } from '@apollo/client/testing';
import { MockedProvider } from '@apollo/client/testing/react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router';
import { GraphQLError } from 'graphql';
import TimeSpentPage from '../../../src/pages/product/time-spent/TimeSpentPage';
import UserAppTimeCard from '../../../src/pages/product/users/UserAppTimeCard';
import { PRODUCT_TIME_SPENT, PRODUCT_TIME_SPENT_USERS_TABLE, USER_APP_TIME } from '../../../src/pages/product/queries';
import { byTestId, click, mount, queryTestId, waitUntil } from '../../dom';
import { COPY } from '../../mocks/analytics';
import { charts, resetCharts } from '../../mocks/charts';

vi.mock('@duncit/table', () => import('../../mocks/table'));
vi.mock('react-chartjs-2', () => import('../../mocks/charts'));

const MIN = 60_000;

const summary = (over: Record<string, unknown> = {}) => ({
  __typename: 'ProductTimeSpent',
  from: '2026-11-01T00:00:00.000Z',
  to: '2026-12-01T00:00:00.000Z',
  granularity: 'DAY',
  total_time_ms: 123 * MIN,
  sessions: 4,
  active_users: 2,
  active_user_days: 3,
  avg_per_user_ms: 61 * MIN,
  avg_daily_per_user_ms: 41 * MIN,
  avg_monthly_per_user_ms: null,
  avg_session_ms: 30 * MIN,
  avg_days_active: 1.5,
  buckets: ['2026-11-10', '2026-11-11'],
  total_series: [33 * MIN, 90 * MIN],
  avg_daily_series: [16 * MIN, 90 * MIN],
  daily_bands: [
    { __typename: 'ProductCount', key: 'under_1m', count: 0 },
    { __typename: 'ProductCount', key: 'over_60m', count: 1 },
  ],
  platforms: [{ __typename: 'ProductTimeShare', key: 'ios', time_ms: 90 * MIN }],
  ...over,
});

const member = (over: Record<string, unknown> = {}) => ({
  __typename: 'ProductTimeSpentUser',
  user_id: 'u-asha',
  user_name: 'Asha Member',
  total_time_ms: 120 * MIN,
  active_days: 2,
  sessions: 3,
  avg_daily_ms: 60 * MIN,
  avg_session_ms: 40 * MIN,
  last_seen_at: '2026-11-11T13:30:00.000Z',
  ...over,
});

const summaryMock = (result: MockedResponse['result']): MockedResponse => ({
  request: { query: PRODUCT_TIME_SPENT, variables: () => true },
  result,
  maxUsageCount: Number.POSITIVE_INFINITY,
});

const tableMock = (rows: unknown[]): MockedResponse => ({
  request: { query: PRODUCT_TIME_SPENT_USERS_TABLE, variables: () => true },
  result: { data: { productTimeSpentUsersTable: { __typename: 'ProductTimeSpentUserTablePage', total: rows.length, rows } } },
  maxUsageCount: Number.POSITIVE_INFINITY,
});

function Where() {
  const location = useLocation();
  return <div data-testid="opened">{`${location.pathname}${location.search}`}</div>;
}

const renderPage = (mocks: MockedResponse[]) =>
  mount(
    <MemoryRouter initialEntries={['/product/time-spent']}>
      <MockedProvider mockLinkDefaultOptions={{ delay: 0 }} mocks={mocks}>
        <Routes>
          <Route path="/product/time-spent" element={<TimeSpentPage />} />
          <Route path="/product/users" element={<Where />} />
        </Routes>
      </MockedProvider>
    </MemoryRouter>
  );

const text = (id: string) => byTestId(id).textContent ?? '';

beforeEach(() => {
  resetCharts();
});

describe('Time Spent page', () => {
  it('writes the averages as durations, draws both trends, and splits days and platforms', async () => {
    await renderPage([summaryMock({ data: { productTimeSpent: summary() } }), tableMock([])]);
    await waitUntil(() => expect(queryTestId('product-time-spent-summary')).not.toBeNull());

    expect(text('product-time-spent-daily')).toContain('41m');
    expect(text('product-time-spent-daily')).toContain(COPY['analytics.product.timeSpent.avgDaily']);
    expect(text('product-time-spent-monthly')).toContain(COPY['analytics.product.timeSpent.none']);
    expect(text('product-time-spent-total')).toContain('2h 3m');
    expect(text('product-time-spent-days')).toContain('1.5');
    expect(text('product-time-spent-users')).toContain('2');
    expect(queryTestId('analytics-trend-prd_time_avg_daily_trend')).not.toBeNull();
    expect(queryTestId('analytics-trend-prd_time_total_trend')).not.toBeNull();

    const page = byTestId('product-time-spent').textContent ?? '';
    expect(page).toContain(COPY['analytics.product.timeSpent.band.over60m']);
    expect(page).toContain(COPY['analytics.product.timeSpent.band.under1m']);
    expect(page).toContain(`${COPY['analytics.product.platform.ios']}1h 30m`);
    expect(page).toContain(COPY['analytics.product.timeSpent.note']);
  });

  it('ranks members with their time written out, and opens a member’s User Analytics from a row', async () => {
    await renderPage([summaryMock({ data: { productTimeSpent: summary() } }), tableMock([member(), member({ user_id: 'u-gone', user_name: null, total_time_ms: 40_000 })])]);
    await waitUntil(() => expect(document.querySelectorAll('[data-testid="table-row"]')).toHaveLength(2));

    const [asha, gone] = document.querySelectorAll<HTMLElement>('[data-testid="table-row"]');
    expect(byTestId('cell-user_name', asha).textContent).toBe('Asha Member');
    expect(byTestId('cell-total_time_ms', asha).textContent).toBe('2h');
    expect(byTestId('cell-avg_daily_ms', asha).textContent).toBe('1h');
    expect(byTestId('cell-avg_session_ms', asha).textContent).toBe('40m');
    // A member whose account is gone is named by their id; under a minute reads in seconds.
    expect(byTestId('cell-user_name', gone).textContent).toBe('u-gone');
    expect(byTestId('cell-total_time_ms', gone).textContent).toBe('40s');

    await click(asha);
    await waitUntil(() => expect(text('opened')).toBe('/product/users?user=u-asha'));
  });

  it('says why the summary could not be read', async () => {
    await renderPage([summaryMock({ errors: [new GraphQLError('Access Denied')] }), tableMock([])]);
    await waitUntil(() => expect(document.querySelector('[role="alert"]')?.textContent).toContain('Access Denied'));
    expect(queryTestId('product-time-spent-summary')).toBeNull();
  });
});

const appTime = (over: Record<string, unknown> = {}) => ({
  __typename: 'UserAppTime',
  user_id: 'u-asha',
  today_ms: 15 * MIN,
  last_7_days_ms: 35 * MIN,
  last_30_days_ms: 75 * MIN,
  this_month_ms: 15 * MIN,
  lifetime_ms: 165 * MIN,
  lifetime_sessions: 9,
  active_days_30: 3,
  avg_per_active_day_ms: 25 * MIN,
  avg_session_ms: 15 * MIN,
  avg_per_active_month_ms: null,
  daily: [
    { __typename: 'UserAppTimeDay', date: '2026-12-01', time_ms: 0, sessions: 0 },
    { __typename: 'UserAppTimeDay', date: '2026-12-02', time_ms: 15 * MIN, sessions: 3 },
  ],
  monthly: [
    { __typename: 'UserAppTimeMonth', month: '2026-11-01', time_ms: 60 * MIN, sessions: 2, active_days: 2 },
    { __typename: 'UserAppTimeMonth', month: '2026-12-01', time_ms: 15 * MIN, sessions: 3, active_days: 1 },
  ],
  ...over,
});

const renderCard = (data: unknown) =>
  mount(
    <MockedProvider
      mockLinkDefaultOptions={{ delay: 0 }}
      mocks={[{ request: { query: USER_APP_TIME, variables: { user_id: 'u-asha' } }, result: { data: { userAppTime: data } } }]}
    >
      <UserAppTimeCard userId="u-asha" />
    </MockedProvider>
  );

describe('User Analytics › Time in app', () => {
  it('shows the member’s time as tiles and switches the chart between days and months', async () => {
    await renderCard(appTime());
    await waitUntil(() => expect(byTestId('product-user-app-time').textContent).toContain('2h 45m'));

    const card = byTestId('product-user-app-time').textContent ?? '';
    expect(card).toContain(`${COPY['analytics.product.timeSpent.today']}15m`);
    expect(card).toContain(COPY['analytics.product.timeSpent.activeDaysOf30'].replace('{days}', '3'));
    expect(card).toContain(`${COPY['analytics.product.timeSpent.avgMonthly']}${COPY['analytics.product.timeSpent.none']}`);
    expect(charts.line?.label).toBe(COPY['analytics.product.timeSpent.userDailyTrend']);
    expect(charts.line?.data.datasets[0].data).toEqual([0, 15 * MIN]);

    const monthly = [...document.querySelectorAll('button')].find((button) => button.textContent === COPY['analytics.product.timeSpent.monthly']);
    if (!monthly) throw new Error('no monthly toggle');
    await click(monthly);
    await waitUntil(() => expect(charts.line?.label).toBe(COPY['analytics.product.timeSpent.userMonthlyTrend']));
    expect(charts.line?.data.datasets[0].data).toEqual([60 * MIN, 15 * MIN]);
  });

  it('says so when the app never timed the member', async () => {
    await renderCard(appTime({ lifetime_sessions: 0, lifetime_ms: 0 }));
    await waitUntil(() => expect(byTestId('product-user-app-time').textContent).toContain(COPY['analytics.product.timeSpent.userEmpty']));
    expect(charts.line).toBeNull();
  });
});
