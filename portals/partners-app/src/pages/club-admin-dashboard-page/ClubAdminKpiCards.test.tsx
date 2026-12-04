import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, fireEvent, screen } from '@testing-library/react';
import type { ClubAdminKpis } from '@duncit/utils';
import ClubAdminKpiCards from './ClubAdminKpiCards';
import { renderWithProviders } from '../../__tests__/render';

afterEach(cleanup);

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

const toggle = () => screen.getByTestId('club-admin-kpi-more-toggle');
const fold = () => document.getElementById(toggle().getAttribute('aria-controls') ?? '');
// A folded group sits in a hidden Collapse, where a heading's accessible name reads as ''; match its h2 by text.
const heading = (name: string) => screen.getByText(name, { selector: 'h2' });

describe('ClubAdminKpiCards', () => {
  it('leads with the Overview group and folds Engagement, Community and Revenue under "See more"', () => {
    renderWithProviders(<ClubAdminKpiCards kpis={KPIS} loading={false} />);
    expect(fold()?.contains(heading('Overview'))).toBe(false);
    ['Engagement', 'Community', 'Revenue'].forEach((name) => expect(fold()?.contains(heading(name))).toBe(true));
    // The folded figures are still written the console's way.
    expect(fold()?.textContent).toContain('₹30,440');
    expect(fold()?.textContent).toContain('73%');
    expect(toggle().getAttribute('aria-expanded')).toBe('false');
  });

  it('opens the folded groups on a click', () => {
    renderWithProviders(<ClubAdminKpiCards kpis={KPIS} loading={false} />);
    fireEvent.click(toggle());
    expect(toggle().textContent).toBe('See less');
    expect(toggle().getAttribute('aria-expanded')).toBe('true');
  });
});
