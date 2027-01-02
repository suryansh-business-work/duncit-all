import { describe, expect, it } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import type { ClubAdminKpis } from '@duncit/utils';

import DashboardKpiGroups from '../DashboardKpiGroups';

const KPIS: ClubAdminKpis = {
  assigned_clubs: 2,
  total_pods: 14,
  upcoming_pods: 3,
  completed_pods: 9,
  total_bookings: 61,
  backed_out: 2,
  total_attendees: 58,
  total_spots: 80,
  fill_rate: 0.725,
  total_followers: 240,
  new_followers: 12,
  avg_rating: 4.6,
  ratings_count: 31,
  active_hosts: 4,
  total_revenue: 30440,
  currency_symbol: '₹',
};

const toggle = () => screen.getByTestId('dashboard-kpi-more');
const fold = () => document.getElementById(toggle().getAttribute('aria-controls') ?? '');

describe('DashboardKpiGroups', () => {
  it('leads with the Overview group and folds Engagement, Community and Revenue', () => {
    render(<DashboardKpiGroups kpis={KPIS} loading={false} />);
    const overview = screen.getByTestId('dashboard-kpi-group-overview');
    expect(overview).toHaveTextContent('14');
    // Each figure says under itself what it counts.
    expect(overview).toHaveTextContent('Clubs you administer');
    expect(fold()).not.toContainElement(overview);
    ['engagement', 'community', 'revenue'].forEach((group) =>
      expect(fold()).toContainElement(screen.getByTestId(`dashboard-kpi-group-${group}`)),
    );
    expect(screen.getByTestId('dashboard-kpi-group-revenue')).toHaveTextContent('₹30,440');
    expect(screen.getByTestId('dashboard-kpi-group-engagement')).toHaveTextContent('73%');
    expect(fold()).toHaveClass('MuiCollapse-hidden');
  });

  it('opens the folded groups on a tap and folds them again', async () => {
    render(<DashboardKpiGroups kpis={KPIS} loading={false} />);
    fireEvent.click(toggle());
    expect(toggle()).toHaveTextContent('See less');
    expect(toggle()).toHaveAttribute('aria-expanded', 'true');
    await waitFor(() => expect(fold()).not.toHaveClass('MuiCollapse-hidden'));

    fireEvent.click(toggle());
    expect(toggle()).toHaveTextContent('See more');
    await waitFor(() => expect(fold()).toHaveClass('MuiCollapse-hidden'));
  });
});
