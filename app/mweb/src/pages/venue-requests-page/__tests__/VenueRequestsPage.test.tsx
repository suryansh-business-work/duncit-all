import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { describe, expect, it, vi } from 'vitest';
import VenueRequestsPage from '..';
import { isAnimated } from '../../../components/motion/__tests__/isAnimated';

// Each tab's list has its own suite; this page only picks which one shows.
vi.mock('@duncit/availability-calendar', () => ({
  VenueEventRequestList: () => <div data-testid="event-list" />,
  SlotRequestHistory: () => <div data-testid="history-list" />,
}));
vi.mock('../../venue-slot-requests-page', () => ({ default: () => <div data-testid="booking-list" /> }));

describe('VenueRequestsPage', () => {
  it('opens on bookings, switches tabs, and each panel rises on entry', () => {
    render(
      <MemoryRouter>
        <VenueRequestsPage />
      </MemoryRouter>,
    );
    expect(isAnimated(screen.getByTestId('booking-list'))).toBe(true);

    fireEvent.click(screen.getByTestId('venue-requests-tab-requests'));
    expect(isAnimated(screen.getByTestId('event-list'))).toBe(true);
    expect(screen.queryByTestId('booking-list')).toBeNull();

    fireEvent.click(screen.getByTestId('venue-requests-tab-history'));
    expect(screen.getByTestId('history-list')).toBeInTheDocument();
  });
});
