import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import type { ClubAdminCategoryRow, ClubAdminClubRow } from '@duncit/utils';

import DashboardCategoryTiles from '../DashboardCategoryTiles';
import DashboardClubBreakdown from '../DashboardClubBreakdown';
import DashboardTrendCard from '../DashboardTrendCard';

const chart = vi.hoisted(() => vi.fn());
vi.mock('@mui/x-charts/LineChart', () => ({
  LineChart: (props: { series: { data: number[]; area?: boolean }[] }) => {
    chart(props);
    return <div data-testid="line-chart">{props.series[0]?.data.join(',')}</div>;
  },
}));

const CLUB: ClubAdminClubRow = {
  club_id: 'c1',
  club_slug: 'pickle',
  club_name: 'Lucknow Pickleball Club',
  total_pods: 31,
  upcoming_pods: 4,
  completed_pods: 27,
  followers: 1240,
  rating: 4.7,
  revenue: 56200,
};

const CATEGORY: ClubAdminCategoryRow = {
  category_id: 'k1',
  name: 'Pickleball',
  super_category: 'Sports',
  clubs: 1,
  pods: 31,
};

const breakdown = (clubs: ClubAdminClubRow[], loading = false) =>
  render(
    <MemoryRouter>
      <DashboardClubBreakdown clubs={clubs} currencySymbol="₹" loading={loading} />
    </MemoryRouter>,
  );

describe('DashboardClubBreakdown', () => {
  it('lists each club with its figures, as a door to its pods', () => {
    breakdown([CLUB]);
    const row = screen.getByTestId('dashboard-club-breakdown-row-c1');
    expect(row).toHaveAttribute('href', '/clubs/c1/pods');
    expect(row).toHaveTextContent('Lucknow Pickleball Club');
    expect(row).toHaveTextContent('Total pods 31');
    expect(row).toHaveTextContent('Followers 1,240');
    expect(row).toHaveTextContent('Revenue ₹56,200');
  });

  it('holds the place while loading, and says when there is no club', () => {
    const { unmount } = breakdown([], true);
    expect(screen.getByTestId('dashboard-club-breakdown-loading')).toBeInTheDocument();
    unmount();
    breakdown([]);
    expect(screen.getByTestId('dashboard-club-breakdown-empty')).toHaveTextContent(
      'No clubs are assigned to you yet.',
    );
  });
});

describe('DashboardCategoryTiles', () => {
  it('lists each category as a plain row with its counts', () => {
    render(<DashboardCategoryTiles categories={[CATEGORY]} loading={false} />);
    const row = screen.getByTestId('dashboard-category-tile-k1');
    expect(row).toHaveTextContent('Sports · Clubs 1 · Pods 31');
    expect(row.querySelector('a, button')).toBeNull();
    expect(screen.getByText('The categories your clubs run under.')).toBeInTheDocument();
  });

  it('holds the place while loading, and says when there is no category', () => {
    const { unmount } = render(<DashboardCategoryTiles categories={[]} loading />);
    expect(screen.getByTestId('dashboard-category-tiles-loading')).toBeInTheDocument();
    unmount();
    render(<DashboardCategoryTiles categories={[]} loading={false} />);
    expect(screen.getByTestId('dashboard-category-tiles-empty')).toHaveTextContent(
      'No category is set on your clubs yet.',
    );
  });
});

describe('DashboardTrendCard', () => {
  const trend = [
    { label: 'Aug', pods: 4, bookings: 20, followers: 5, revenue: 4000 },
    { label: 'Sep', pods: 6, bookings: 31, followers: 9, revenue: 7500 },
  ];

  it('titles the card and draws the pods line without a fill', () => {
    render(<DashboardTrendCard trend={trend} />);
    expect(screen.getByTestId('dashboard-trend-card-title')).toHaveTextContent('Monthly trend');
    expect(screen.getByTestId('line-chart')).toHaveTextContent('4,6');
    expect(chart.mock.calls[0][0].series[0].area).toBeUndefined();
  });

  it('says there is no trend for fewer than two points', () => {
    render(<DashboardTrendCard trend={[]} />);
    expect(screen.getByTestId('dashboard-trend-card-empty')).toBeInTheDocument();
  });
});
