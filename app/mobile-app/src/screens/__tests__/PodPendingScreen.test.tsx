import { fireEvent, screen } from '@testing-library/react-native';

import { PodPendingScreen } from '@/screens/PodPendingScreen';
import {
  CategoryMediaType,
  HostVenueRequestKind,
  PodType,
  PodVenueApproval,
} from '@/generated/graphql/graphql';
import { usePodPendingView, type PodPendingView } from '@/hooks/usePodPendingView';
import { renderWithProviders } from '@/utils/test-utils';

let mockRouteParams: { podId: string } | undefined = { podId: 'p1' };
jest.mock('@react-navigation/native', () => ({
  useNavigation: () => ({ canGoBack: () => true, goBack: jest.fn(), navigate: jest.fn() }),
  useRoute: () => ({ params: mockRouteParams }),
}));
jest.mock('@/hooks/usePodPendingView', () => ({ usePodPendingView: jest.fn() }));
jest.mock('@/components/host-request-toast/HostRequestActions', () => {
  const { Text } = jest.requireActual('react-native');
  return {
    HostRequestActions: (props: {
      venueId: string;
      update: { kind: string } | null;
      onSent: () => void;
    }) => (
      <Text testID="host-request-actions" onPress={props.onSent}>
        {`${props.venueId} ${props.update?.kind ?? 'none'}`}
      </Text>
    ),
  };
});
const mockedUse = usePodPendingView as jest.Mock;

const view: PodPendingView = {
  pod: {
    id: 'p1',
    pod_title: 'Sunset Jam',
    pod_images_and_videos: [{ url: 'https://cdn/a.jpg', type: CategoryMediaType.Image }],
    pod_date_time: '2026-08-01T18:30:00.000Z',
    pod_end_date_time: null,
    place_label: 'The Loft',
    place_detail: null,
    venue_approval_status: PodVenueApproval.Pending,
    pod_type: PodType.Paid,
    host_venue: null,
  },
  category_name: 'Music',
  expected_earnings: 900,
  currency_symbol: '₹',
  request_update: null,
  venue: {
    venue_id: 'v1',
    venue_name: 'The Loft',
    contact_person: 'Asha Rao',
    phone: '+91 9876543210',
    email: 'loft@venues.in',
    address: '12 MG Road',
    lat: null,
    lng: null,
  },
  club_admin: {
    user_id: 'u9',
    name: 'Ravi Kumar',
    profile_photo: null,
    phone: '+91 9000000001',
    whatsapp: null,
    email: null,
  },
};

beforeEach(() => {
  jest.clearAllMocks();
  mockRouteParams = { podId: 'p1' };
});

describe('PodPendingScreen', () => {
  it('shows the spinner while the view loads', () => {
    mockedUse.mockReturnValue({ view: null, isLoading: true, error: undefined });
    renderWithProviders(<PodPendingScreen />);
    expect(screen.getByTestId('pod-pending-loading')).toBeOnTheScreen();
    // Until the pod is known the bar names neither a slot request nor a review.
    expect(screen.getByTestId('pod-pending-screen-title')).toHaveTextContent('');
    expect(screen.queryByRole('heading')).toBeNull();
  });

  it('surfaces a load error', () => {
    mockedUse.mockReturnValue({ view: null, isLoading: false, error: new Error('forbidden') });
    renderWithProviders(<PodPendingScreen />);
    expect(screen.getByTestId('pod-pending-error')).toHaveTextContent('forbidden');
  });

  it('falls back to the error state when the view is missing without an error', () => {
    mockedUse.mockReturnValue({ view: null, isLoading: false, error: undefined });
    renderWithProviders(<PodPendingScreen />);
    // The pod-specific load-failed copy, not the generic one.
    expect(screen.getByTestId('pod-pending-error')).toHaveTextContent(
      'This pod could not be loaded.',
    );
  });

  it('renders the banner and all three cards', () => {
    mockedUse.mockReturnValue({ view, isLoading: false, error: undefined });
    renderWithProviders(<PodPendingScreen />);
    expect(mockedUse).toHaveBeenCalledWith('p1');
    expect(screen.getByTestId('pod-pending-banner')).toBeOnTheScreen();
    expect(screen.getByRole('heading', { name: 'Slot Request Sent' })).toBeOnTheScreen();
    expect(screen.getByTestId('pod-pending-summary')).toBeOnTheScreen();
    expect(screen.getByTestId('venue-pending-card')).toBeOnTheScreen();
    expect(screen.getByTestId('club-admin-card')).toBeOnTheScreen();
  });

  const updateOf = (kind: HostVenueRequestKind) => ({
    kind,
    pod_id: 'p1',
    pod_title: 'Sunset Jam',
    pod_type: 'PAID',
    no_of_spots: 20,
    venue_id: 'v1',
    venue_name: 'The Loft',
    start_at: '2026-08-01T18:30:00.000Z',
    end_at: '2026-08-01T20:30:00.000Z',
    reason: null,
    happened_at: '2026-07-01T00:00:00.000Z',
    auto_cancel_in_seconds: null,
    terms: null,
  });

  it('offers another venue after an auto-cancel, and re-reads once the new request is sent', () => {
    const refetch = jest.fn().mockRejectedValue(new Error('offline'));
    mockedUse.mockReturnValue({
      view: {
        ...view,
        pod: { ...view.pod, venue_approval_status: PodVenueApproval.Declined },
        request_update: updateOf(HostVenueRequestKind.Expired),
      },
      isLoading: false,
      error: undefined,
      refetch,
    });
    renderWithProviders(<PodPendingScreen />);

    expect(screen.getByTestId('host-request-actions')).toHaveTextContent('v1 EXPIRED');
    expect(screen.getByText('Your request was cancelled automatically.')).toBeOnTheScreen();
    expect(screen.getByText('Cancelled: time ran out')).toBeOnTheScreen();
    expect(screen.getByTestId('venue-pending-badge')).toHaveTextContent('Timed out');
    fireEvent.press(screen.getByTestId('host-request-actions'));
    expect(refetch).toHaveBeenCalled();
  });

  it('offers another venue beside a counter, and after a refusal recorded before updates', () => {
    mockedUse.mockReturnValue({
      view: { ...view, request_update: updateOf(HostVenueRequestKind.Countered) },
      isLoading: false,
      error: undefined,
    });
    const first = renderWithProviders(<PodPendingScreen />);
    expect(screen.getByTestId('host-request-actions')).toHaveTextContent('v1 COUNTERED');
    expect(screen.getByText('The venue sent a counter offer.')).toBeOnTheScreen();
    first.unmount();

    mockedUse.mockReturnValue({
      view: { ...view, pod: { ...view.pod, venue_approval_status: PodVenueApproval.Declined } },
      isLoading: false,
      error: undefined,
    });
    renderWithProviders(<PodPendingScreen />);
    expect(screen.getByTestId('host-request-actions')).toHaveTextContent('v1 none');
  });

  it('offers nothing of the kind while the venue is simply deciding', () => {
    mockedUse.mockReturnValue({ view, isLoading: false, error: undefined });
    renderWithProviders(<PodPendingScreen />);
    expect(screen.queryByTestId('host-request-actions')).toBeNull();
  });

  it('omits the venue and admin cards when neither is on file', () => {
    mockRouteParams = undefined;
    mockedUse.mockReturnValue({
      view: { ...view, venue: null, club_admin: null },
      isLoading: false,
      error: undefined,
    });
    renderWithProviders(<PodPendingScreen />);
    expect(mockedUse).toHaveBeenCalledWith('');
    expect(screen.getByTestId('pod-pending-summary')).toBeOnTheScreen();
    expect(screen.queryByTestId('venue-pending-card')).toBeNull();
    expect(screen.queryByTestId('club-admin-card')).toBeNull();
  });

  // No slot is asked of an external venue, so the screen is not headed as a slot request.
  it('is headed "Venue review" at an external venue', () => {
    const host_venue = {
      name: 'Chai Courtyard',
      address: '7 Vibhuti Khand',
      landmark: '',
      google_place_id: null,
      image_urls: [],
      review_status: 'PENDING',
      rejection_reason: null,
    } as unknown as PodPendingView['pod']['host_venue'];
    mockedUse.mockReturnValue({
      view: { ...view, venue: null, pod: { ...view.pod, host_venue } },
      isLoading: false,
      error: undefined,
    });
    renderWithProviders(<PodPendingScreen />);
    expect(screen.getByTestId('own-venue-review')).toBeOnTheScreen();
    expect(screen.getByText('Venue review')).toBeOnTheScreen();
  });
});
