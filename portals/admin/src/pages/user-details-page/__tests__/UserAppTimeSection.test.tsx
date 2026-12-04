import { describe, expect, it, vi } from 'vitest';
import { fireEvent, screen } from '@testing-library/react';
import type { MockedResponse } from '@apollo/client/testing';
import { GraphQLError } from 'graphql';
import { formatDay } from '@duncit/app-settings';
import UserAppTimeSection from '../UserAppTimeSection';
import { barsOf } from '../UserAppTimeSection/AppTimeChart';
import { USER_APP_TIME } from '../UserAppTimeSection/queries';
import { renderWithProviders } from './testkit';

/**
 * chart.js paints to a <canvas> jsdom cannot draw; the probe publishes the
 * bars the component computed and runs its tooltip the way Chart.js would.
 */
vi.mock('react-chartjs-2', () => ({
  Bar: (
    props: Readonly<{
      data: { labels: string[]; datasets: { data: number[] }[] };
      options: { plugins: { tooltip: { callbacks: { label: (item: { parsed: { y: number }; dataIndex: number }) => string } } } };
      'aria-label': string;
    }>
  ) => (
    <div
      data-testid="bar-chart"
      aria-label={props['aria-label']}
      data-labels={JSON.stringify(props.data.labels)}
      data-values={JSON.stringify(props.data.datasets[0].data)}
      data-tooltip={props.options.plugins.tooltip.callbacks.label({ parsed: { y: props.data.datasets[0].data.at(-1) ?? 0 }, dataIndex: props.data.labels.length - 1 })}
    />
  ),
}));

const USER_ID = 'u-time-1';
const MIN = 60_000;

const days = Array.from({ length: 30 }, (_unused, index) => ({
  __typename: 'UserAppTimeDay',
  date: new Date(Date.UTC(2026, 10, 3 + index)).toISOString().slice(0, 10),
  time_ms: index === 29 ? 15 * MIN : 0,
  sessions: index === 29 ? 3 : 0,
}));
const months = Array.from({ length: 12 }, (_unused, index) => ({
  __typename: 'UserAppTimeMonth',
  month: `2026-${String(index + 1).padStart(2, '0')}-01`,
  time_ms: index === 11 ? 15 * MIN : index * MIN,
  sessions: index === 11 ? 3 : 1,
  active_days: 1,
}));

const appTime = (over: Record<string, unknown> = {}) => ({
  __typename: 'UserAppTime',
  user_id: USER_ID,
  today_ms: 15 * MIN,
  last_7_days_ms: 35 * MIN,
  last_30_days_ms: 75 * MIN,
  this_month_ms: 15 * MIN,
  lifetime_ms: 165 * MIN,
  lifetime_sessions: 9,
  lifetime_active_days: 5,
  active_days_30: 3,
  avg_per_active_day_ms: 25 * MIN,
  avg_session_ms: 40_000,
  avg_per_active_day_lifetime_ms: 33 * MIN,
  avg_per_active_month_ms: null,
  first_day: '2025-12-15',
  daily: days,
  monthly: months,
  platforms: [
    { __typename: 'ProductTimeShare', key: 'android', time_ms: 160 * MIN },
    { __typename: 'ProductTimeShare', key: 'mweb', time_ms: 5 * MIN },
    { __typename: 'ProductTimeShare', key: 'smart_tv', time_ms: MIN },
  ],
  ...over,
});

const mock = (result: MockedResponse['result'], extra: Partial<MockedResponse> = {}): MockedResponse => ({
  request: { query: USER_APP_TIME, variables: { user_id: USER_ID } },
  result,
  maxUsageCount: Number.POSITIVE_INFINITY,
  ...extra,
});

const tile = (key: string) => screen.getByTestId(`admin-user-app-time-${key}`);

describe('UserAppTimeSection', () => {
  it('shows a spinner while the time loads', () => {
    renderWithProviders(<UserAppTimeSection userId={USER_ID} />, { mocks: [mock({ data: { userAppTime: appTime() } }, { delay: 60_000 })] });
    expect(screen.getByRole('progressbar', { name: 'Loading time in app' })).toBeInTheDocument();
  });

  it('writes each window and average as a duration, with its context', async () => {
    renderWithProviders(<UserAppTimeSection userId={USER_ID} />, { mocks: [mock({ data: { userAppTime: appTime() } })] });
    expect(await screen.findByTestId('admin-user-app-time-today')).toHaveTextContent('Today15m');
    expect(tile('last7')).toHaveTextContent('35m');
    expect(tile('last30')).toHaveTextContent('1h 15m');
    expect(tile('month')).toHaveTextContent('15m');
    expect(tile('daily')).toHaveTextContent('25m');
    expect(tile('daily')).toHaveTextContent('Active on 3 of the last 30 days');
    expect(tile('session')).toHaveTextContent('40s');
    // No month of the last 12 had any use: the average says so instead of "0m".
    expect(tile('monthly')).toHaveTextContent('Not enough data');
    expect(tile('lifetime')).toHaveTextContent('2h 45m');
    expect(tile('lifetime')).toHaveTextContent(`Since ${formatDay('2025-12-15')}`);
    expect(screen.getByTestId('admin-user-app-time-lifetime-facts')).toHaveTextContent('9 sessions on 5 days in total, 33m on an average day.');
    const platforms = screen.getByTestId('admin-user-app-time-platforms');
    expect(platforms).toHaveTextContent('Android app: 2h 40m');
    expect(platforms).toHaveTextContent('Mobile web: 5m');
    // A platform with no words of its own reads as its key rather than disappearing.
    expect(platforms).toHaveTextContent('smart_tv: 1m');
  });

  it('draws the last 30 days, then the last 12 months, each bar telling its time and sessions', async () => {
    renderWithProviders(<UserAppTimeSection userId={USER_ID} />, { mocks: [mock({ data: { userAppTime: appTime() } })] });
    const daily = await screen.findByTestId('bar-chart');
    expect(daily).toHaveAttribute('aria-label', 'Time per day, last 30 days');
    expect(JSON.parse(daily.dataset.values ?? '[]')).toHaveLength(30);
    expect(daily.dataset.tooltip).toBe('15m in 3 sessions');

    fireEvent.click(screen.getByTestId('admin-user-app-time-view-monthly'));
    const monthly = screen.getByTestId('bar-chart');
    expect(monthly).toHaveAttribute('aria-label', 'Time per month, last 12 months');
    expect(JSON.parse(monthly.dataset.labels ?? '[]')).toEqual(months.map((month) => formatDay(month.month)));
    expect(monthly.dataset.tooltip).toBe('15m in 3 sessions');

    fireEvent.click(screen.getByTestId('admin-user-app-time-view-daily'));
    expect(screen.getByTestId('bar-chart')).toHaveAttribute('aria-label', 'Time per day, last 30 days');
  });

  it('keeps the chosen view when the selected button is pressed again', async () => {
    renderWithProviders(<UserAppTimeSection userId={USER_ID} />, { mocks: [mock({ data: { userAppTime: appTime() } })] });
    await screen.findByTestId('bar-chart');
    fireEvent.click(screen.getByTestId('admin-user-app-time-view-daily'));
    expect(screen.getByTestId('bar-chart')).toHaveAttribute('aria-label', 'Time per day, last 30 days');
  });

  it('says so when the app never timed the member', async () => {
    renderWithProviders(<UserAppTimeSection userId={USER_ID} />, {
      mocks: [mock({ data: { userAppTime: appTime({ lifetime_sessions: 0, first_day: null, platforms: [] }) } })],
    });
    expect(await screen.findByTestId('admin-user-app-time-empty')).toHaveTextContent('No time in the app recorded yet');
    expect(screen.queryByTestId('bar-chart')).not.toBeInTheDocument();
  });

  it('shows why the time could not be read', async () => {
    renderWithProviders(<UserAppTimeSection userId={USER_ID} />, { mocks: [mock({ errors: [new GraphQLError('Out of city scope')] })] });
    expect(await screen.findByTestId('admin-user-app-time-error')).toHaveTextContent('Out of city scope');
  });
});

describe('barsOf', () => {
  it('reads the daily bars from the days and the monthly bars from the months', () => {
    const time = { daily: [{ date: '2026-12-02', time_ms: 5, sessions: 1 }], monthly: [{ month: '2026-12-01', time_ms: 9, sessions: 2, active_days: 1 }] };
    expect(barsOf(time, 'daily')).toEqual({ labels: [formatDay('2026-12-02')], values: [5], sessions: [1] });
    expect(barsOf(time, 'monthly')).toEqual({ labels: [formatDay('2026-12-01')], values: [9], sessions: [2] });
  });
});
