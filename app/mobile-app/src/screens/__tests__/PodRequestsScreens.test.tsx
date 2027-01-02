import { screen } from '@testing-library/react-native';

import { PartnerSide } from '@/generated/graphql/graphql';
import { HostPodRequestsScreen, VenuePodRequestsScreen } from '@/screens/PodRequestsScreen';
import { renderWithProviders } from '@/utils/test-utils';

let mockVenueId: string | null;
jest.mock('@/hooks/useMyVenues', () => ({
  useMyVenues: () => ({
    venues: [],
    venue: null,
    venueId: mockVenueId,
    selectVenue: jest.fn(),
    isLoading: false,
    error: null,
  }),
}));
jest.mock('@/hooks/useTranslation', () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}));
jest.mock('@/components/StackScreen', () => ({
  StackScreen: ({ children }: { children: unknown }) => children,
}));
jest.mock('@/components/pod-requests/PodRequestsSection', () => ({
  PodRequestsSection: mockStub('requests-section'),
}));
jest.mock('@/components/studio-options/SelectedVenueBar', () => ({
  SelectedVenueBar: mockStub('venue-bar'),
}));

function mockStub(testID: string) {
  return (props: object) =>
    jest
      .requireActual('react')
      .createElement(jest.requireActual('react-native').View, { ...props, testID });
}

describe('Pod requests screens', () => {
  it('lists the host side inbox with no venue picker', () => {
    renderWithProviders(<HostPodRequestsScreen />);
    expect(screen.getByTestId('requests-section').props.side).toBe(PartnerSide.Host);
    expect(screen.queryByTestId('venue-bar')).toBeNull();
  });

  it("lists the picked venue's inbox under the picker", () => {
    mockVenueId = 'v1';
    renderWithProviders(<VenuePodRequestsScreen />);
    const section = screen.getByTestId('requests-section');
    expect(section.props.side).toBe(PartnerSide.Venue);
    expect(section.props.venueId).toBe('v1');
    expect(screen.getByTestId('venue-bar')).toBeOnTheScreen();
  });

  it('asks for no requests until a venue is picked', () => {
    mockVenueId = null;
    renderWithProviders(<VenuePodRequestsScreen />);
    expect(screen.getByTestId('venue-bar')).toBeOnTheScreen();
    expect(screen.queryByTestId('requests-section')).toBeNull();
  });
});
