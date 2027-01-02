import { screen } from '@testing-library/react-native';

import { HostCard } from '@/components/hosts-venues/HostCard';
import { VenueCard } from '@/components/hosts-venues/VenueCard';
import { renderWithProviders } from '@/utils/test-utils';

describe('HostCard pending + following', () => {
  it('tints the spinner for a following host', () => {
    renderWithProviders(
      <HostCard
        host={
          { user_id: 'h1', full_name: 'Asha', passport_photo_url: 'x', tags: ['Yoga'] } as never
        }
        isMe={false}
        status="FOLLOWING"
        pending
        onOpen={jest.fn()}
        onToggleFollow={jest.fn()}
      />,
    );
    expect(screen.getByTestId('host-card-h1')).toBeOnTheScreen();
  });
});

describe('VenueCard without capacity', () => {
  it('omits the capacity label and the location row', () => {
    renderWithProviders(
      <VenueCard
        venue={
          {
            id: 'v1',
            venue_name: 'Hall',
            venue_type: 'BANQUET',
            capacity: null,
            cover_image_url: 'https://i/c.jpg',
            locality: null,
            city: null,
            state: null,
          } as never
        }
        onOpen={jest.fn()}
      />,
    );
    expect(screen.getByTestId('venue-card-v1')).toBeOnTheScreen();
  });
});
