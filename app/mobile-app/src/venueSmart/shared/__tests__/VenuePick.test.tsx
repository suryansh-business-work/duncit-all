import { screen } from '@testing-library/react-native';
import { spacing } from '@duncit/auth-tokens';

import { VenuePickBar, withVenuePick } from '@/venueSmart/shared/VenuePick';
import { renderWithProviders } from '@/utils/test-utils';

jest.mock('@/components/studio-options/SelectedVenueBar', () => {
  const { Text } = jest.requireActual('react-native');
  return {
    SelectedVenueBar: ({ venue }: { venue: { id: string } }) => <Text>{venue.id}</Text>,
  };
});

const venue = { id: 'v1', venue_name: 'Hall' };

const bar = (inset?: boolean) => {
  const Screen = withVenuePick(() => (
    <VenuePickBar venues={[venue]} venue={venue} onSelect={jest.fn()} inset={inset} />
  ));
  renderWithProviders(<Screen />);
  return screen.getByTestId('venue-smart-venue-pick');
};

describe('VenuePickBar gutter', () => {
  it('keeps its own side gutter on a page whose content is not padded', () => {
    expect(bar(true)).toHaveStyle({ paddingLeft: spacing.screen, paddingTop: 12 });
    expect(screen.getByText('v1')).toBeOnTheScreen();
  });

  it('adds no gutter inside content that is already padded', () => {
    expect(bar()).toHaveStyle({ paddingLeft: 0, paddingTop: 0 });
  });
});
