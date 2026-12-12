import { Linking } from 'react-native';
import { fireEvent, screen } from '@testing-library/react-native';
import type { StudioAppPromo } from '@duncit/utils';

import { StudioAppCard } from '@/components/StudioAppCard';
import { useStudioAppPromo } from '@/hooks/useStudioAppPromo';
import { renderWithProviders } from '@/utils/test-utils';

jest.mock('@/hooks/useStudioAppPromo', () => ({ useStudioAppPromo: jest.fn() }));

const mockPromo = jest.mocked(useStudioAppPromo);
const PLAY = 'https://play.google.com/store/apps/details?id=com.duncit.venue';
const APPLE = 'https://apps.apple.com/app/id6740000001';

const venue: StudioAppPromo = {
  studio: 'venue',
  name: 'Venue Studio',
  aboutKey: 'studioMenu.getApp.venue',
  links: [
    { store: 'PLAY', url: PLAY, labelKey: 'studioMenu.getApp.googlePlay' },
    { store: 'APP_STORE', url: APPLE, labelKey: 'studioMenu.getApp.appStore' },
  ],
};

beforeEach(() => {
  jest.spyOn(Linking, 'openURL').mockResolvedValue(true);
});

afterEach(() => jest.restoreAllMocks());

describe('StudioAppCard', () => {
  it('names the app, says what it is for, and offers both stores it is live on', () => {
    mockPromo.mockReturnValue(venue);
    renderWithProviders(<StudioAppCard target={{ mode: 'VENUE' }} />);

    expect(mockPromo).toHaveBeenCalledWith({ mode: 'VENUE' });
    expect(screen.getByRole('heading', { name: 'Get the Venue Studio app' })).toBeOnTheScreen();
    expect(
      screen.getByText('Run your venue, bookings and food orders from one app.'),
    ).toBeOnTheScreen();
    expect(screen.getByText('Get it on Google Play')).toBeOnTheScreen();
    expect(screen.getByText('Download on the App Store')).toBeOnTheScreen();
  });

  it('opens each store page outside the app', () => {
    mockPromo.mockReturnValue(venue);
    renderWithProviders(<StudioAppCard target={{ mode: 'VENUE' }} testID="venue-app" />);

    fireEvent.press(screen.getByTestId('venue-app-play'));
    expect(Linking.openURL).toHaveBeenLastCalledWith(PLAY);
    fireEvent.press(screen.getByTestId('venue-app-app_store'));
    expect(Linking.openURL).toHaveBeenLastCalledWith(APPLE);
  });

  it('shows only the store the app is live on', () => {
    mockPromo.mockReturnValue({
      studio: 'gig',
      name: 'Gig Jobs',
      aboutKey: 'studioMenu.getApp.gig',
      links: [{ store: 'APP_STORE', url: APPLE, labelKey: 'studioMenu.getApp.appStore' }],
    });
    renderWithProviders(<StudioAppCard target={{ studio: 'gig' }} />);

    expect(screen.getByText('Get the Gig Jobs app')).toBeOnTheScreen();
    expect(
      screen.getByText('Find paid gigs near you, or post one, from one app.'),
    ).toBeOnTheScreen();
    expect(screen.getByTestId('studio-app-card-app_store')).toBeOnTheScreen();
    expect(screen.queryByTestId('studio-app-card-play')).toBeNull();
  });

  it('draws nothing when there is no app to offer', () => {
    mockPromo.mockReturnValue(null);
    renderWithProviders(<StudioAppCard target={{ mode: 'HOST' }} />);
    expect(screen.queryByTestId('studio-app-card')).toBeNull();
  });
});
