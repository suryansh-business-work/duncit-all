import { screen } from '@testing-library/react-native';

import { useVenuePricing } from '@/hooks/useVenuePricing';
import { useVenuesWithSettings } from '@/hooks/useVenuesWithSettings';
import { VenuePricingScreen } from '@/screens/VenuePricingScreen/VenuePricingScreen';
import { renderWithProviders } from '@/utils/test-utils';

jest.mock('@react-navigation/native', () => ({
  useNavigation: () => ({ canGoBack: () => true, navigate: jest.fn(), goBack: jest.fn() }),
}));
jest.mock('@/hooks/useVenuesWithSettings', () => ({ useVenuesWithSettings: jest.fn() }));
jest.mock('@/hooks/useVenuePricing', () => ({ useVenuePricing: jest.fn() }));

describe('VenuePricingScreen', () => {
  it('tells an owner with no venue so, and draws no pricing form', () => {
    (useVenuesWithSettings as jest.Mock).mockReturnValue({
      venues: [],
      venue: null,
      venueId: null,
      selectVenue: jest.fn(),
      isLoading: false,
      error: null,
      refetch: jest.fn(),
    });
    (useVenuePricing as jest.Mock).mockReturnValue({
      pricing: null,
      save: jest.fn(),
      isLoading: false,
      error: null,
    });
    renderWithProviders(<VenuePricingScreen />);
    expect(screen.getByTestId('venue-pricing-empty')).toBeOnTheScreen();
    expect(screen.queryByTestId('venue-pricing-not-configured')).toBeNull();
    expect(screen.queryByTestId('venue-pricing-load-error')).toBeNull();
  });
});
