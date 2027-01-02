import { screen } from '@testing-library/react-native';
import { radii } from '@duncit/auth-tokens';

import { AppImage } from '@/components/AppImage';
import { ExternalVenueNotice } from '@/components/details/ExternalVenueNotice';
import { renderWithProviders } from '@/utils/test-utils';

const venue = { name: 'Chai Courtyard', image_urls: ['https://img/a.jpg', 'https://img/b.jpg'] };

describe('the external venue notice', () => {
  it('warns the member who manages the venue, and shows the host’s photos', () => {
    renderWithProviders(<ExternalVenueNotice venue={venue} />);
    expect(screen.getByTestId('external-venue-notice')).toBeOnTheScreen();
    expect(screen.getByText('External venue, chosen by the host')).toBeOnTheScreen();
    expect(screen.getByText(/Duncit does not own or manage it\./)).toBeOnTheScreen();
    expect(screen.getAllByLabelText('Photo of Chai Courtyard')).toHaveLength(2);
    // A photo's corner is the smallest radius token (4px).
    expect(screen.UNSAFE_getAllByType(AppImage).map((p) => p.props.style.borderRadius)).toEqual([
      radii.xs,
      radii.xs,
    ]);
  });

  it.each([
    ['before payment', { venue, compact: true }],
    ['when the host added none', { venue: { ...venue, image_urls: [] } }],
  ])('keeps to the warning %s', (_when, props) => {
    renderWithProviders(<ExternalVenueNotice {...props} />);
    expect(screen.getByTestId('external-venue-notice')).toBeOnTheScreen();
    expect(screen.queryByLabelText('Photo of Chai Courtyard')).toBeNull();
  });
});
