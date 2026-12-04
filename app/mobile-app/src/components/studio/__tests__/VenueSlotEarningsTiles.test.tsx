import { fireEvent, screen } from '@testing-library/react-native';
import { formatMoney, type VenueOwnerStats } from '@duncit/utils';

import { VenueSlotEarningsTiles } from '@/components/studio/VenueSlotEarningsTiles';
import { renderWithProviders } from '@/utils/test-utils';

const STATS: VenueOwnerStats = {
  total_venues: 1,
  approved_venues: 1,
  total_capacity: 40,
  potential_earning: 12000,
  booked_earning: 4500,
  upcoming_slots: 7,
  booked_slots: 3,
  pending_requests: 2,
};

const FOLDED = ['booked_slots', 'total_capacity'];

describe('VenueSlotEarningsTiles', () => {
  it('leads with earnings, upcoming slots and pending requests, each written its own way', () => {
    renderWithProviders(<VenueSlotEarningsTiles stats={STATS} />);

    expect(screen.getByTestId('venue-slot-earnings-potential_earning')).toHaveTextContent(
      `Potential earning${formatMoney(12000)}`,
      { exact: false },
    );
    expect(screen.getByTestId('venue-slot-earnings-booked_earning')).toHaveTextContent(
      formatMoney(4500),
      {
        exact: false,
      },
    );
    expect(screen.getByTestId('venue-slot-earnings-upcoming_slots')).toHaveTextContent('7', {
      exact: false,
    });
    expect(screen.getByTestId('venue-slot-earnings-pending_requests')).toHaveTextContent('2', {
      exact: false,
    });
    FOLDED.forEach((key) => expect(screen.queryByTestId(`venue-slot-earnings-${key}`)).toBeNull());
  });

  it('opens booked slots and capacity under "See more", and folds them again', () => {
    renderWithProviders(<VenueSlotEarningsTiles stats={STATS} />);
    const toggle = screen.getByTestId('venue-slot-earnings-more');
    expect(toggle).toHaveTextContent('See more');
    expect(toggle.props['aria-expanded']).toBe(false);

    fireEvent.press(toggle);
    expect(screen.getByTestId('venue-slot-earnings-more')).toHaveTextContent('See less');
    expect(screen.getByTestId('venue-slot-earnings-more').props['aria-expanded']).toBe(true);
    expect(screen.getByTestId('venue-slot-earnings-booked_slots')).toHaveTextContent('3', {
      exact: false,
    });
    expect(screen.getByTestId('venue-slot-earnings-total_capacity')).toHaveTextContent('40', {
      exact: false,
    });

    fireEvent.press(screen.getByTestId('venue-slot-earnings-more'));
    expect(screen.getByTestId('venue-slot-earnings-more')).toHaveTextContent('See more');
    FOLDED.forEach((key) => expect(screen.queryByTestId(`venue-slot-earnings-${key}`)).toBeNull());
  });
});
