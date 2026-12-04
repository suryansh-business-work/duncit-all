import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, fireEvent, screen, waitFor } from '@testing-library/react';
import { formatMoney, type VenueOwnerStats } from '@duncit/utils';
import VenueStatCards from './VenueStatCards';
import { renderWithProviders } from '../../__tests__/render';

afterEach(cleanup);

const STATS: VenueOwnerStats = {
  total_venues: 2,
  approved_venues: 1,
  total_capacity: 1500,
  potential_earning: 12000,
  booked_earning: 4000,
  upcoming_slots: 6,
  booked_slots: 3,
  pending_requests: 1,
};

const toggle = () => screen.getByTestId('venue-stat-more-toggle');
/** The fold the toggle names in aria-controls: MUI marks it hidden while it is closed. */
const fold = () => document.getElementById(toggle().getAttribute('aria-controls') ?? '');
const folded = () => fold()?.classList.contains('MuiCollapse-hidden');

describe('VenueStatCards', () => {
  it('leads with earnings, upcoming slots and pending requests', () => {
    renderWithProviders(<VenueStatCards stats={STATS} loading={false} />);
    expect(screen.getByTestId('venue-stat-potential_earning').textContent).toContain(formatMoney(12000));
    expect(screen.getByTestId('venue-stat-booked_earning').textContent).toContain(formatMoney(4000));
    expect(screen.getByTestId('venue-stat-upcoming_slots').textContent).toContain('6');
    expect(screen.getByTestId('venue-stat-pending_requests').textContent).toContain('1');
  });

  it('keeps booked slots and capacity folded under "See more" until it is opened, then folds them again', async () => {
    renderWithProviders(<VenueStatCards stats={STATS} loading={false} />);
    expect(toggle().textContent).toBe('See more');
    expect(toggle().getAttribute('aria-expanded')).toBe('false');
    expect(folded()).toBe(true);
    // The two folded tiles live in the fold, not beside the key four.
    expect(fold()?.querySelector('[data-testid="venue-stat-booked_slots"]')).toBeTruthy();
    expect(fold()?.querySelector('[data-testid="venue-stat-total_capacity"]')).toBeTruthy();
    expect(fold()?.querySelector('[data-testid="venue-stat-booked_earning"]')).toBeNull();

    fireEvent.click(toggle());
    expect(toggle().textContent).toBe('See less');
    expect(toggle().getAttribute('aria-expanded')).toBe('true');
    await waitFor(() => expect(folded()).toBe(false));
    expect(screen.getByTestId('venue-stat-booked_slots').textContent).toContain('3');
    // Counts are written the Indian way, like every other figure in the console.
    expect(screen.getByTestId('venue-stat-total_capacity').textContent).toContain('1,500');

    fireEvent.click(toggle());
    expect(toggle().textContent).toBe('See more');
    await waitFor(() => expect(folded()).toBe(true));
  });
});
