import { fireEvent, screen } from '@testing-library/react-native';

import {
  MyVenuePricingInclusionDocument,
  SetMyVenuePricingInclusionDocument,
} from '@/graphql/pricing-inclusion';
import { useMe } from '@/hooks/useMe';
import { HostOfferPricingScreen } from '@/screens/HostOptionScreens';
import { graphqlRequest } from '@/services/graphql.client';
import { renderWithProviders } from '@/utils/test-utils';

jest.mock('@/components/AppHeader', () => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { View: V } = require('react-native');
  return { AppHeader: () => <V testID="app-header-stub" /> };
});
jest.mock('@react-navigation/native', () => ({
  useNavigation: () => ({ canGoBack: () => true, goBack: jest.fn() }),
}));
jest.mock('@/services/graphql.client', () => ({ graphqlRequest: jest.fn() }));
jest.mock('@/hooks/useMe', () => ({ useMe: jest.fn() }));
const mockRequest = graphqlRequest as jest.Mock;
const mockedMe = useMe as jest.Mock;

const signedIn = (roles: string[]) =>
  mockedMe.mockReturnValue({ data: { me: { user_id: 'u1', roles } }, isLoading: false });

const ID = 'host-pricing-inclusion';

function answer(doc: unknown) {
  if (doc === MyVenuePricingInclusionDocument) {
    return Promise.resolve({
      // The host has set their GST position and leaves the commission to the venue.
      myVenuePricingInclusion: { venue_gst_inclusive: true, venue_commission_inclusive: null },
      venuePricingInclusionDefaults: { gst_inclusive: true, commission_inclusive: false },
    });
  }
  if (doc === SetMyVenuePricingInclusionDocument) {
    return Promise.resolve({
      setMyVenuePricingInclusion: { venue_gst_inclusive: false, venue_commission_inclusive: null },
    });
  }
  return Promise.reject(new Error('unexpected request'));
}

beforeEach(() => {
  jest.clearAllMocks();
  mockRequest.mockImplementation(answer);
});

describe('HostOfferPricingScreen', () => {
  it("shows the host's own switches under the Venue Offer Pricing title", async () => {
    signedIn(['HOST']);
    renderWithProviders(<HostOfferPricingScreen />);
    expect(screen.getByTestId('host-offer-pricing-screen')).toBeOnTheScreen();
    expect(await screen.findByTestId(ID)).toBeOnTheScreen();
    expect(screen.getByTestId(`${ID}-venue_gst_inclusive-row-switch`).props.value).toBe(true);
    expect(
      screen.getByTestId(`${ID}-venue_commission_inclusive-follow`).props['aria-checked'],
    ).toBe(true);
    expect(
      screen.getByText('Follow the venue’s setting (Duncit’s default: on top)'),
    ).toBeOnTheScreen();
  });

  it('saves a change as the host, keeping the followed switch as null', async () => {
    signedIn(['HOST']);
    renderWithProviders(<HostOfferPricingScreen />);
    const gst = await screen.findByTestId(`${ID}-venue_gst_inclusive-row-switch`);
    fireEvent(gst, 'valueChange', false);
    fireEvent.press(screen.getByTestId(`${ID}-save`));
    expect(await screen.findByTestId(`${ID}-saved`)).toHaveTextContent('Pricing settings saved');
    expect(mockRequest).toHaveBeenCalledWith(
      SetMyVenuePricingInclusionDocument,
      { input: { venue_gst_inclusive: false, venue_commission_inclusive: null } },
      { auth: true },
    );
  });

  it('says when the settings could not be loaded', async () => {
    signedIn(['HOST']);
    mockRequest.mockRejectedValue(new Error('offline'));
    renderWithProviders(<HostOfferPricingScreen />);
    expect(await screen.findByTestId(`${ID}-load-failed`)).toHaveTextContent(
      'Could not load the pricing settings. Please try again.',
    );
  });

  it('shows nothing to someone who is not a host, and asks nothing', () => {
    signedIn(['MEMBER']);
    renderWithProviders(<HostOfferPricingScreen />);
    expect(screen.getByTestId('host-offer-pricing-screen')).toBeOnTheScreen();
    expect(screen.queryByTestId(ID)).toBeNull();
    expect(screen.queryByTestId(`${ID}-loading`)).toBeNull();
    expect(mockRequest).not.toHaveBeenCalled();
  });
});
