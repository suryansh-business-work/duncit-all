import { Share } from 'react-native';
import { fireEvent, screen, waitFor } from '@testing-library/react-native';

import { PodDetailsScreen } from '@/screens/PodDetailsScreen';
import { IncrementPodHitsDocument, JoinFreePodDocument } from '@/graphql/details';
import { MyBookingClashesDocument } from '@/graphql/pod-booking-clash';
import { usePodDetails, useResolvedPodId } from '@/hooks/useDetails';
import { graphqlRequest } from '@/services/graphql.client';
import { useCartStore } from '@/stores/cart.store';
import { useExploreStore } from '@/stores/explore.store';
import { useStudioModeStore } from '@/stores/studio-mode.store';
import { ApiError } from '@/utils/errors';
import { renderWithProviders } from '@/utils/test-utils';
import { agreementView } from '@/utils/venue-offer-fixture';

// The network is offline by default (a share falls back to the plain pod
// link); a test that needs a mutation to succeed resolves it per document.
jest.mock('@/services/graphql.client', () => ({
  ...jest.requireActual('@/services/graphql.client'),
  graphqlRequest: jest.fn(),
}));
const mockGraphql = graphqlRequest as jest.Mock;

jest.mock('@/services/cart', () => ({
  ...jest.requireActual('@/services/cart'),
  getCartLines: jest.fn().mockResolvedValue([]),
  setCartLines: jest.fn().mockResolvedValue(undefined),
}));

// The sheet's own behavior is covered in ProductDetailSheet.test — stub it here
// with a button that reports a picked variant, so the screen's variant→cart
// wiring is exercised without the sheet's data fetching.
jest.mock('@/components/details/ProductDetailSheet', () => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const React = require('react');
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { Pressable, Text } = require('react-native');
  return {
    ProductDetailSheet: ({ onUpdateLine }: { onUpdateLine?: (q: number, v: unknown) => void }) =>
      onUpdateLine
        ? React.createElement(
            React.Fragment,
            null,
            React.createElement(
              Pressable,
              {
                testID: 'sheet-stub-add-variant',
                onPress: () =>
                  onUpdateLine(2, {
                    id: 'v9',
                    label: 'L / Blue',
                    unit_cost: 240,
                    image_url: 'http://x/v9.jpg',
                    max: 3,
                  }),
              },
              React.createElement(Text, null, 'stub'),
            ),
            React.createElement(
              Pressable,
              {
                testID: 'sheet-stub-add-imageless-variant',
                onPress: () =>
                  onUpdateLine(1, {
                    id: 'v10',
                    label: 'S / Red',
                    unit_cost: 220,
                    image_url: '',
                    max: 3,
                  }),
              },
              React.createElement(Text, null, 'stub2'),
            ),
          )
        : null,
  };
});

let mockSaved = false;
let mockLiked = false;
let mockLikeCount = 3;
jest.mock('@/hooks/useDetails', () => ({
  usePodDetails: jest.fn(),
  useResolvedPodId: jest.fn((p: { podId?: string }) => ({
    podId: p?.podId ?? '',
    resolving: false,
  })),
  usePodActions: () => ({
    liked: mockLiked,
    likeCount: mockLikeCount,
    saved: mockSaved,
    savePending: false,
    toggleLike: jest.fn(),
    toggleSave: jest.fn(),
  }),
  usePodComments: () => ({
    comments: [],
    isLoading: false,
    error: null,
    add: jest.fn().mockResolvedValue(undefined),
    remove: jest.fn(),
  }),
}));

const mockBackout = jest.fn().mockResolvedValue(undefined);
const mockCancelBackout = jest.fn().mockResolvedValue(undefined);
const mockCancelSpot = jest.fn().mockResolvedValue(undefined);
jest.mock('@/hooks/usePodHistory', () => ({
  usePodBackout: () => ({ backout: mockBackout, busy: false }),
  usePodCancelBackout: () => ({ cancelBackout: mockCancelBackout, busy: false }),
  usePodCancelSpot: () => ({ cancelSpot: mockCancelSpot, busy: false }),
}));

// Products gated on by default so the Pod Shop renders; the off path has its
// own test below.
const mockFeatureFlag = jest.fn().mockReturnValue(true);
jest.mock('@/hooks/useFeatureFlag', () => ({
  useFeatureFlag: (key: string, fallback?: boolean) => mockFeatureFlag(key, fallback),
}));
jest.mock('@/hooks/usePolicies', () => ({
  usePolicy: () => ({ data: null, isLoading: false }),
}));
jest.mock('@/hooks/usePublicFinance', () => ({
  usePublicFinance: () => ({ gstPct: 18, currency: '₹' }),
}));
let mockAds: unknown[] = [];
jest.mock('@/hooks/useActiveAds', () => ({
  useActiveAds: () => ({ ads: mockAds, loading: false }),
}));

// The chat card has its own spec; here it only has to be this pod's room.
jest.mock('@/components/chat-preview/ChatPreviewCard', () => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { Text } = require('react-native');
  return {
    ChatPreviewCard: (props: {
      kind: string;
      id: string;
      onOpen: () => void;
      isExpired?: boolean;
    }) => (
      <Text
        testID={props.isExpired ? 'chat-preview-stub-ended' : 'chat-preview-stub'}
        onPress={props.onOpen}
      >{`${props.kind}:${props.id}`}</Text>
    ),
  };
});

const mockGoBack = jest.fn();
const mockNavigate = jest.fn();
const mockPush = jest.fn();
jest.mock('@react-navigation/native', () => ({
  useNavigation: () => ({
    canGoBack: () => true,
    goBack: mockGoBack,
    navigate: mockNavigate,
    push: mockPush,
  }),
  useRoute: () => ({ params: { podId: 'p1', title: 'Pod 1' } }),
  useFocusEffect: (cb: () => void) => cb(),
}));

const mockedPod = usePodDetails as jest.Mock;
const mockedResolvedPodId = useResolvedPodId as jest.Mock;
const resolvedPodIdImpl = mockedResolvedPodId.getMockImplementation();

const pod = {
  id: 'p1',
  pod_id: 'pod-1',
  pod_title: 'Sunset Jam',
  pod_description: 'A fun jam',
  pod_info: null,
  pod_images_and_videos: [],
  pod_hosts_id: [],
  host_names: ['Asha'],
  pod_attendees: ['u1'],
  // Always in the future so the expired-pod checkout guard never trips.
  pod_date_time: new Date(Date.now() + 86_400_000).toISOString(),
  pod_end_date_time: null,
  pod_mode: 'PHYSICAL',
  meeting_platform: null,
  meeting_url: null,
  meeting_notes: null,
  pod_type: 'FREE',
  pod_amount: 0,
  no_of_spots: 5,
  zone_name: null,
  club_id: 'c1',
  club_slug: 's',
  location_id: null,
  venue_id: null,
  place_label: 'Cafe',
  place_detail: null,
  what_this_pod_offers: ['Music'],
  available_perks: [],
  payment_terms: null,
  pod_hits: 12,
  pod_occurrence: 'ONE_TIME',
  place_charges: [],
  products_enabled: false,
  product_requests: [],
  like_count: 3,
  liked_by_me: false,
  comment_count: 1,
};

const podData = {
  pod,
  venue: null,
  location: null,
  viewerId: 'me',
  membershipState: null,
  people: [],
  categoryCrumbs: [],
  refetch: jest.fn().mockResolvedValue(undefined),
};

beforeEach(() => {
  mockGoBack.mockClear();
  mockNavigate.mockClear();
  mockBackout.mockClear();
  mockCancelBackout.mockClear();
  mockCancelBackout.mockResolvedValue(undefined);
  mockCancelSpot.mockReset();
  mockCancelSpot.mockResolvedValue(undefined);
  mockAds = [];
  mockedResolvedPodId.mockImplementation(resolvedPodIdImpl);
  mockGraphql.mockReset();
  mockGraphql.mockRejectedValue(new Error('offline'));
  mockFeatureFlag.mockReturnValue(true);
  mockSaved = false;
  mockLiked = false;
  mockLikeCount = 3;
  useExploreStore.setState({ likeOverride: {}, commentDelta: {} });
  useStudioModeStore.setState({ mode: 'USER' });
  useCartStore.setState({ lines: [], hydrated: true });
});

describe('PodDetailsScreen', () => {
  it('shows the spinner while loading', () => {
    mockedPod.mockReturnValue({
      pod: null,
      viewerId: 'me',
      savedInitially: false,
      isLoading: true,
      refetch: jest.fn().mockResolvedValue(undefined),
    });
    renderWithProviders(<PodDetailsScreen />);
    expect(screen.getByTestId('pod-details-loading')).toBeOnTheScreen();
  });

  it('counts one view of the pod it opens, with the token when there is one (same as mWeb)', () => {
    mockedPod.mockReturnValue({
      pod: null,
      viewerId: 'me',
      savedInitially: false,
      isLoading: true,
      refetch: jest.fn().mockResolvedValue(undefined),
    });
    renderWithProviders(<PodDetailsScreen />);
    const counted = mockGraphql.mock.calls.filter(([doc]) => doc === IncrementPodHitsDocument);
    expect(counted).toEqual([[IncrementPodHitsDocument, { id: 'p1' }, { auth: true }]]);
  });

  it('counts nothing while a shared link has not resolved to a pod yet', () => {
    mockedResolvedPodId.mockReturnValue({ podId: '', resolving: true });
    mockedPod.mockReturnValue({
      pod: null,
      savedInitially: false,
      isLoading: false,
      refetch: jest.fn().mockResolvedValue(undefined),
    });
    renderWithProviders(<PodDetailsScreen />);
    expect(mockGraphql).not.toHaveBeenCalledWith(
      IncrementPodHitsDocument,
      expect.anything(),
      expect.anything(),
    );
  });

  it('shows the loader while a shared slug link is still resolving', () => {
    // Still resolving on every render, not just the first (the screen re-renders on mount).
    mockedResolvedPodId.mockReturnValue({ podId: '', resolving: true });
    mockedPod.mockReturnValue({
      pod: null,
      savedInitially: false,
      isLoading: false,
      refetch: jest.fn().mockResolvedValue(undefined),
    });
    renderWithProviders(<PodDetailsScreen />);
    expect(screen.getByTestId('pod-details-loading')).toBeOnTheScreen();
  });

  it('shows the error state when the pod is missing and goes back', () => {
    mockedPod.mockReturnValue({
      pod: null,
      savedInitially: false,
      isLoading: false,
      refetch: jest.fn().mockResolvedValue(undefined),
    });
    renderWithProviders(<PodDetailsScreen />);
    expect(screen.getByTestId('pod-details-error')).toBeOnTheScreen();
    fireEvent.press(screen.getByLabelText('Go back'));
    expect(mockGoBack).toHaveBeenCalled();
  });

  it('shows the POD_DETAILS sponsored banner between the accordions and support link', () => {
    mockedPod.mockReturnValue({ ...podData, isLoading: false, savedInitially: false });
    renderWithProviders(<PodDetailsScreen />);
    expect(screen.queryByTestId('ad-slot-POD_DETAILS')).toBeNull();

    mockAds = [
      {
        id: 'ad1',
        ad_type: 'IMAGE',
        media_url: 'https://cdn/ad.jpg',
        redirect_url: null,
        ad_title: 'Sponsored Gear',
        position: 'POD_DETAILS',
      },
    ];
    renderWithProviders(<PodDetailsScreen />);
    expect(screen.getByTestId('ad-slot-POD_DETAILS')).toBeOnTheScreen();
    expect(screen.getByText('Sponsored Gear')).toBeOnTheScreen();
  });

  it('reflects a saved pod and opens venue details', () => {
    mockSaved = true;
    mockedPod.mockReturnValue({
      ...podData,
      venue: { id: 'v1', venue_name: 'Hall', lat: 1.2, lng: 3.4 },
      savedInitially: true,
      isLoading: false,
    });
    renderWithProviders(<PodDetailsScreen />);
    expect(screen.getByTestId('pod-save')).toBeOnTheScreen();
    fireEvent.press(screen.getByTestId('pod-venue-details'));
    expect(mockNavigate).toHaveBeenCalledWith('VenueDetails', { venueId: 'v1' });
    fireEvent.press(screen.getByTestId('pod-contact-support'));
    expect(mockNavigate).toHaveBeenCalledWith('SupportTickets', {
      podId: 'p1',
      podTitle: 'Sunset Jam',
    });
  });

  it('opens, posts to, and closes the comments sheet', async () => {
    mockedPod.mockReturnValue({ ...podData, savedInitially: false, isLoading: false });
    renderWithProviders(<PodDetailsScreen />);
    fireEvent.press(screen.getByTestId('pod-comment-btn'));
    fireEvent.changeText(screen.getByTestId('pod-comment-input'), 'Nice pod');
    fireEvent.press(screen.getByTestId('pod-comment-send'));
    fireEvent.press(screen.getByTestId('pod-comments-close'));
    expect(screen.getByTestId('pod-details-screen')).toBeOnTheScreen();
  });

  it('cancels and views terms from the backout dialog', () => {
    mockedPod.mockReturnValue({
      ...podData,
      pod: { ...pod, pod_type: 'PAID', pod_amount: 500 },
      membershipState: { is_member: true, can_join: false, can_backout: true },
      savedInitially: false,
      isLoading: false,
    });
    renderWithProviders(<PodDetailsScreen />);
    fireEvent.press(screen.getByTestId('pod-backout'));
    fireEvent.press(screen.getByTestId('backout-view-terms'));
    expect(mockNavigate).toHaveBeenCalledWith('Policy', { slug: 'backout-terms' });
    fireEvent.press(screen.getByTestId('pod-backout'));
    fireEvent.press(screen.getByTestId('backout-cancel'));
    expect(screen.getByTestId('pod-details-screen')).toBeOnTheScreen();
  });

  it('closes the backout dialog when confirmation fails', async () => {
    mockBackout.mockRejectedValueOnce(new Error('cannot backout'));
    mockedPod.mockReturnValue({
      ...podData,
      pod: { ...pod, pod_type: 'PAID', pod_amount: 500 },
      membershipState: { is_member: true, can_join: false, can_backout: true },
      savedInitially: false,
      isLoading: false,
    });
    renderWithProviders(<PodDetailsScreen />);
    fireEvent.press(screen.getByTestId('pod-backout'));
    fireEvent.press(screen.getByTestId('backout-confirm'));
    // The dialog releases the member's one seat; a refusal still closes it.
    await waitFor(() => expect(mockBackout).toHaveBeenCalledWith('p1', 1));
    await waitFor(() => expect(screen.queryByTestId('backout-confirm')).toBeNull());
  });

  it('renders the overview, hides the empty pod shop, social bar and goes back', () => {
    mockedPod.mockReturnValue({ ...podData, savedInitially: false, isLoading: false });
    renderWithProviders(<PodDetailsScreen />);
    expect(screen.getByText('Sunset Jam')).toBeOnTheScreen();
    expect(screen.getByTestId('pod-info-attendees-stat')).toHaveTextContent('1 going · ');
    // No products listed → the Pod Shop section is not rendered at all (bug 12).
    expect(screen.queryByTestId('pod-shop')).toBeNull();
    // No agreement with a venue to show this reader.
    expect(screen.queryByTestId('venue-agreement-card')).toBeNull();
    expect(screen.getByTestId('pod-save')).toBeOnTheScreen();
    expect(screen.getByTestId('accordion-about')).toBeOnTheScreen();
    fireEvent.press(screen.getByTestId('pod-view-club'));
    fireEvent.press(screen.getByTestId('detail-back'));
    expect(mockGoBack).toHaveBeenCalled();
  });

  it("shows the reader's side of the venue agreement under the schedule once both sides agreed", () => {
    mockedPod.mockReturnValue({
      ...podData,
      pod: { ...pod, my_venue_agreement: agreementView() },
      savedInitially: false,
      isLoading: false,
    });
    renderWithProviders(<PodDetailsScreen />);
    expect(screen.getByTestId('venue-agreement-card')).toBeOnTheScreen();
    expect(screen.getByText('Agreement AGR-000042')).toBeOnTheScreen();
    expect(screen.getByTestId('venue-agreement-card-payout-range')).toHaveProp(
      'aria-label',
      '₹916 min / ₹2,136 max',
    );
  });

  it('shows the Pod Shop when the pod has products', () => {
    mockedPod.mockReturnValue({
      ...podData,
      pod: {
        ...podData.pod,
        club: {
          club_id: 'c1',
          club_name: 'Jazz Club',
          club_description: 'Live jazz',
          club_feature_images_and_videos: [{ url: 'http://x/logo.jpg' }],
        },
        product_requests: [
          {
            product_id: 'pr1',
            product_name: 'Drum sticks',
            available_count: 5,
            unit_cost: 200,
            image_url: '',
            images: [],
          },
        ],
      },
      savedInitially: false,
      isLoading: false,
    });
    renderWithProviders(<PodDetailsScreen />);
    expect(screen.getByTestId('pod-shop')).toBeOnTheScreen();
    // Club details card (with name) renders instead of just the View-club button.
    expect(screen.getByText('Jazz Club')).toBeOnTheScreen();
  });

  it('adds a pod-shop product to the cart while the pod checkout stays membership-only', async () => {
    mockedPod.mockReturnValue({
      ...podData,
      pod: {
        ...podData.pod,
        // A paid pod — its membership is bought through Checkout.
        pod_type: 'PAID',
        pod_amount: 500,
        products_enabled: true,
        product_requests: [
          {
            product_id: 'pr1',
            product_name: 'Drum sticks',
            available_count: 5,
            unit_cost: 200,
            image_url: '',
            images: [],
          },
        ],
      },
      savedInitially: false,
      isLoading: false,
    });
    renderWithProviders(<PodDetailsScreen />);
    fireEvent.press(screen.getByTestId('pod-shop-add-pr1'));
    // The product is added to the cart (bought separately via the product
    // checkout), NOT mixed into the pod-membership payment.
    expect(useCartStore.getState().lines.some((l) => l.product_id === 'pr1')).toBe(true);
    fireEvent.press(screen.getByTestId('pod-book'));
    // Book first asks for a time clash (offline here, so it never blocks).
    await waitFor(() =>
      expect(mockNavigate).toHaveBeenCalledWith('Checkout', { podId: 'p1', seats: 1 }),
    );
  });

  it('adds a picked variant line to the cart from the product detail sheet', () => {
    mockedPod.mockReturnValue({
      ...podData,
      pod: {
        ...podData.pod,
        product_requests: [
          {
            product_id: 'pr1',
            product_name: 'Drum sticks',
            available_count: 5,
            unit_cost: 200,
            image_url: '',
            images: [],
          },
          {
            product_id: 'pr2',
            product_name: 'Drum pad',
            available_count: 4,
            unit_cost: 300,
            image_url: '',
            images: [],
            free_delivery_above: 300,
          },
        ],
      },
      savedInitially: false,
      isLoading: false,
    });
    renderWithProviders(<PodDetailsScreen />);
    fireEvent.press(screen.getByTestId('pod-shop-info-pr1'));
    fireEvent.press(screen.getByTestId('sheet-stub-add-variant'));
    const line = useCartStore.getState().lines.find((l) => l.variant_id === 'v9');
    expect(line).toMatchObject({
      pod_id: 'p1',
      product_id: 'pr1',
      variant_label: 'L / Blue',
      unit_cost: 240,
      quantity: 2,
      max_quantity: 3,
      image_url: 'http://x/v9.jpg',
      // No product threshold → the variant line carries null.
      free_delivery_above: null,
    });
    // A variant with no image of its own falls back to the pod row's image.
    fireEvent.press(screen.getByTestId('sheet-stub-add-imageless-variant'));
    const imageless = useCartStore.getState().lines.find((l) => l.variant_id === 'v10');
    expect(imageless?.image_url).toBe('');
    // A product WITH a threshold threads it onto its variant lines too.
    fireEvent.press(screen.getByTestId('pod-shop-info-pr2'));
    fireEvent.press(screen.getByTestId('sheet-stub-add-variant'));
    const thresholdLine = useCartStore
      .getState()
      .lines.find((l) => l.product_id === 'pr2' && l.variant_id === 'v9');
    expect(thresholdLine?.free_delivery_above).toBe(300);
  });

  it('hides the Pod Shop when products are gated off, even with products', () => {
    mockFeatureFlag.mockReturnValue(false);
    mockedPod.mockReturnValue({
      ...podData,
      pod: {
        ...podData.pod,
        product_requests: [
          {
            product_id: 'pr1',
            product_name: 'Drum sticks',
            available_count: 5,
            unit_cost: 200,
            image_url: '',
            images: [],
          },
        ],
      },
      savedInitially: false,
      isLoading: false,
    });
    renderWithProviders(<PodDetailsScreen />);
    expect(screen.queryByTestId('pod-shop')).toBeNull();
  });

  it('toggles like and opens the comments sheet', () => {
    mockedPod.mockReturnValue({ ...podData, savedInitially: false, isLoading: false });
    renderWithProviders(<PodDetailsScreen />);
    fireEvent.press(screen.getByTestId('pod-like-btn'));
    fireEvent.press(screen.getByTestId('pod-comment-btn'));
    expect(screen.getByTestId('pod-comments-sheet')).toBeOnTheScreen();
  });

  it('opens an attendee profile from the attendees avatar group', () => {
    mockedPod.mockReturnValue({ ...podData, savedInitially: false, isLoading: false });
    renderWithProviders(<PodDetailsScreen />);
    fireEvent.press(screen.getByTestId('attendees-avatar-group'));
    fireEvent.press(screen.getByTestId('attendee-row-u1'));
    expect(mockNavigate).toHaveBeenCalledWith('PublicProfile', { userId: 'u1' });
  });

  it('asks the server for the meeting link of a virtual pod', async () => {
    mockedPod.mockReturnValue({
      ...podData,
      pod: { ...podData.pod, pod_mode: 'VIRTUAL', meeting_url: 'https://meet/x' },
      savedInitially: false,
      isLoading: false,
    });
    mockGraphql.mockRejectedValue(new Error('The pod has not started yet'));
    renderWithProviders(<PodDetailsScreen />);
    fireEvent.press(screen.getByTestId('pod-join-meeting'));
    expect(await screen.findByTestId('pod-join-meeting-error')).toHaveTextContent(
      'The pod has not started yet',
    );
  });

  it("opens the venue from the ticket's place row", () => {
    mockedPod.mockReturnValue({
      ...podData,
      venue: { id: 'v1', venue_name: 'Hall', lat: 1.2, lng: 3.4 },
      savedInitially: false,
      isLoading: false,
    });
    renderWithProviders(<PodDetailsScreen />);
    fireEvent.press(screen.getByTestId('pod-venue-details'));
    expect(mockNavigate).toHaveBeenCalledWith('VenueDetails', { venueId: 'v1' });
  });

  it('joins a free pod outright from the footer CTA, without checkout', async () => {
    mockGraphql.mockImplementation((doc: unknown) =>
      doc === JoinFreePodDocument
        ? Promise.resolve({ joinFreePod: { id: 'p1' } })
        : Promise.reject(new Error('offline')),
    );
    const refetch = jest.fn().mockResolvedValue(undefined);
    mockedPod.mockReturnValue({ ...podData, refetch, savedInitially: false, isLoading: false });
    renderWithProviders(<PodDetailsScreen />);
    expect(screen.getByText('Join')).toBeOnTheScreen();
    fireEvent.press(screen.getByTestId('pod-book'));
    await waitFor(() => expect(refetch).toHaveBeenCalled());
    expect(mockGraphql).toHaveBeenCalledWith(
      JoinFreePodDocument,
      { podId: 'p1', referral: null, seats: 1 },
      { auth: true },
    );
    expect(mockNavigate).not.toHaveBeenCalledWith('Checkout', expect.anything());
    // Lands on the same confirmation a paid booking ends on (ticket download).
    expect(mockNavigate).toHaveBeenCalledWith('FreeJoinSuccess', { podId: 'p1' });
  });

  it('tells the stats and the chat a pod is over only once it has ended', () => {
    const at = (hours: number) => new Date(Date.now() + hours * 3_600_000).toISOString();
    const show = (start: number, end: number) =>
      mockedPod.mockReturnValue({
        ...podData,
        pod: { ...pod, pod_date_time: at(start), pod_end_date_time: at(end) },
        savedInitially: false,
        isLoading: false,
      });
    show(-1, 1);
    const { unmount } = renderWithProviders(<PodDetailsScreen />);
    expect(screen.getByTestId('pod-info-spots-left-stat')).toBeOnTheScreen();
    expect(screen.getByTestId('chat-preview-stub')).toBeOnTheScreen();
    unmount();

    show(-3, -1);
    renderWithProviders(<PodDetailsScreen />);
    expect(screen.getByTestId('pod-info-joined-stat')).toHaveTextContent('Joined 1 of 5');
    expect(screen.queryByTestId('pod-info-spots-left-stat')).toBeNull();
    expect(screen.getByTestId('chat-preview-stub-ended')).toBeOnTheScreen();
  });

  describe('a pod that has started but not ended', () => {
    const ongoingPod = {
      ...pod,
      pod_date_time: new Date(Date.now() - 3_600_000).toISOString(),
      pod_end_date_time: new Date(Date.now() + 3_600_000).toISOString(),
    };
    const joinable = () =>
      mockGraphql.mockImplementation((doc: unknown) =>
        doc === JoinFreePodDocument
          ? Promise.resolve({ joinFreePod: { id: 'p1' } })
          : Promise.reject(new Error('offline')),
      );

    it('shows it as ongoing, asks first, and joins only on Yes', async () => {
      joinable();
      mockedPod.mockReturnValue({
        ...podData,
        pod: ongoingPod,
        savedInitially: false,
        isLoading: false,
      });
      renderWithProviders(<PodDetailsScreen />);
      // The chip's icon renders as a glyph in front of the label.
      expect(screen.getByTestId('pod-info-time-chip')).toHaveTextContent(/Pod ongoing$/);
      expect(screen.queryByTestId('pod-booking-closed')).toBeNull();
      fireEvent.press(screen.getByTestId('pod-book'));
      expect(screen.getByText('This pod is already ongoing')).toBeOnTheScreen();
      expect(mockGraphql).not.toHaveBeenCalledWith(
        JoinFreePodDocument,
        expect.anything(),
        expect.anything(),
      );
      fireEvent.press(screen.getByTestId('ongoing-join-dialog-confirm'));
      await waitFor(() =>
        expect(mockNavigate).toHaveBeenCalledWith('FreeJoinSuccess', { podId: 'p1' }),
      );
    });

    it('joins nothing when the member cancels the ask', async () => {
      joinable();
      mockedPod.mockReturnValue({
        ...podData,
        pod: ongoingPod,
        savedInitially: false,
        isLoading: false,
      });
      renderWithProviders(<PodDetailsScreen />);
      fireEvent.press(screen.getByTestId('pod-book'));
      fireEvent.press(screen.getByTestId('ongoing-join-dialog-cancel'));
      await waitFor(() => expect(screen.queryByText('This pod is already ongoing')).toBeNull());
      expect(mockGraphql).not.toHaveBeenCalledWith(
        JoinFreePodDocument,
        expect.anything(),
        expect.anything(),
      );
    });
  });

  describe('a time clash with another booked pod', () => {
    const clash = {
      target_pod_id: 'p1',
      pod_id: 'other',
      pod_slug: 'friday-jam',
      club_slug: 'jazz-club',
      pod_title: 'Friday Jam',
      pod_date_time: '2026-11-06T13:30:00.000Z',
      pod_end_date_time: '2026-11-06T15:30:00.000Z',
    };
    const withClash = () =>
      mockGraphql.mockImplementation((doc: unknown) => {
        if (doc === MyBookingClashesDocument) return Promise.resolve({ myBookingClashes: [clash] });
        if (doc === JoinFreePodDocument) return Promise.resolve({ joinFreePod: { id: 'p1' } });
        return Promise.reject(new Error('offline'));
      });

    it('shows the clash before joining and joins only on Force book', async () => {
      withClash();
      mockedPod.mockReturnValue({ ...podData, savedInitially: false, isLoading: false });
      renderWithProviders(<PodDetailsScreen />);
      fireEvent.press(screen.getByTestId('pod-book'));
      expect(await screen.findByText('Friday Jam')).toBeOnTheScreen();
      expect(mockGraphql).not.toHaveBeenCalledWith(
        JoinFreePodDocument,
        expect.anything(),
        expect.anything(),
      );
      fireEvent.press(screen.getByTestId('booking-clash-force'));
      await waitFor(() =>
        expect(mockNavigate).toHaveBeenCalledWith('FreeJoinSuccess', { podId: 'p1' }),
      );
    });

    it('books nothing on Cancel booking', async () => {
      withClash();
      mockedPod.mockReturnValue({ ...podData, savedInitially: false, isLoading: false });
      renderWithProviders(<PodDetailsScreen />);
      fireEvent.press(screen.getByTestId('pod-book'));
      fireEvent.press(await screen.findByTestId('booking-clash-cancel'));
      await waitFor(() => expect(screen.queryByText('Friday Jam')).toBeNull());
      expect(mockGraphql).not.toHaveBeenCalledWith(
        JoinFreePodDocument,
        expect.anything(),
        expect.anything(),
      );
    });

    it('opens the clashing pod so the member can free that spot', async () => {
      withClash();
      mockedPod.mockReturnValue({ ...podData, savedInitially: false, isLoading: false });
      renderWithProviders(<PodDetailsScreen />);
      fireEvent.press(screen.getByTestId('pod-book'));
      fireEvent.press(await screen.findByTestId('booking-clash-open-other'));
      expect(mockPush).toHaveBeenCalledWith('PodDetails', {
        clubSlug: 'jazz-club',
        podSlug: 'friday-jam',
      });
      expect(mockGraphql).not.toHaveBeenCalledWith(
        JoinFreePodDocument,
        expect.anything(),
        expect.anything(),
      );
    });
  });

  it('stays on the pod and never lands on the confirmation when the free join fails', async () => {
    mockGraphql.mockImplementation((doc: unknown) =>
      Promise.reject(new Error(doc === JoinFreePodDocument ? 'Pod is full' : 'offline')),
    );
    mockedPod.mockReturnValue({ ...podData, savedInitially: false, isLoading: false });
    renderWithProviders(<PodDetailsScreen />);
    fireEvent.press(screen.getByTestId('pod-book'));
    expect(await screen.findByTestId('pod-join-error')).toHaveTextContent('Pod is full');
    expect(mockNavigate).not.toHaveBeenCalledWith('FreeJoinSuccess', expect.anything());
  });

  it('sends the pod host to Host Studio instead of booking their own pod', () => {
    mockedPod.mockReturnValue({
      ...podData,
      pod: { ...pod, pod_hosts_id: ['me'] },
      savedInitially: false,
      isLoading: false,
    });
    renderWithProviders(<PodDetailsScreen />);
    expect(screen.queryByTestId('pod-book')).toBeNull();
    fireEvent.press(screen.getByTestId('pod-go-dashboard'));
    expect(useStudioModeStore.getState().mode).toBe('HOST');
    expect(mockNavigate).toHaveBeenCalledWith('HostManage');
  });

  it('shows "Pod Booked" for an existing member and backs out instead of paying again', async () => {
    mockedPod.mockReturnValue({
      ...podData,
      pod: { ...pod, pod_type: 'PAID', pod_amount: 500 },
      membershipState: { is_member: true, can_join: false, can_backout: true },
      savedInitially: false,
      isLoading: false,
    });
    renderWithProviders(<PodDetailsScreen />);
    expect(screen.getByTestId('pod-booked-label')).toBeOnTheScreen();
    expect(screen.queryByTestId('pod-book')).toBeNull();
    fireEvent.press(screen.getByTestId('pod-backout'));
    fireEvent.press(screen.getByTestId('backout-confirm'));
    await screen.findByTestId('backout-dialog');
    expect(mockBackout).toHaveBeenCalledWith('p1', 1);
  });

  it('ends with this pod’s chat, which opens the pod’s room', () => {
    mockedPod.mockReturnValue({ ...podData, savedInitially: false, isLoading: false });
    renderWithProviders(<PodDetailsScreen />);
    expect(screen.getByTestId('chat-preview-stub')).toHaveTextContent('POD:p1');
    fireEvent.press(screen.getByTestId('chat-preview-stub'));
    expect(mockNavigate).toHaveBeenCalledWith('ChatRoom', { podId: 'p1', title: 'Sunset Jam' });
  });

  it('shows the refund estimate inside the backout dialog for a paid member', () => {
    mockedPod.mockReturnValue({
      ...podData,
      pod: { ...pod, pod_type: 'PAID', pod_amount: 500 },
      membershipState: {
        is_member: true,
        can_join: false,
        can_backout: true,
        backout_refund_amount: 450,
        backout_deduction_pct: 10,
      },
      savedInitially: false,
      isLoading: false,
    });
    renderWithProviders(<PodDetailsScreen />);
    fireEvent.press(screen.getByTestId('pod-backout'));
    expect(screen.getByTestId('backout-refund-amount')).toBeOnTheScreen();
  });

  it('restores the booking via Keep My Spot while a backout is in process', async () => {
    mockedPod.mockReturnValue({
      ...podData,
      membershipState: {
        is_member: false,
        can_join: false,
        backout_in_process: true,
        can_cancel_backout: true,
        backout_attempts_used: 1,
        backout_attempts_max: 3,
      },
      savedInitially: false,
      isLoading: false,
    });
    renderWithProviders(<PodDetailsScreen />);
    fireEvent.press(screen.getByTestId('pod-keep-spot'));
    expect(screen.getByTestId('keep-spot-dialog')).toBeOnTheScreen();
    fireEvent.press(screen.getByTestId('keep-spot-confirm'));
    await waitFor(() => expect(mockCancelBackout).toHaveBeenCalledWith('p1'));
    expect(screen.queryByTestId('keep-spot-error')).toBeNull();
  });

  it('keeps the Keep-My-Spot dialog open with the server message on failure', async () => {
    mockCancelBackout.mockRejectedValueOnce(new Error('A replacement has been confirmed'));
    mockedPod.mockReturnValue({
      ...podData,
      membershipState: {
        is_member: false,
        can_join: false,
        backout_in_process: true,
        can_cancel_backout: true,
      },
      savedInitially: false,
      isLoading: false,
    });
    renderWithProviders(<PodDetailsScreen />);
    fireEvent.press(screen.getByTestId('pod-keep-spot'));
    fireEvent.press(screen.getByTestId('keep-spot-confirm'));
    await screen.findByTestId('keep-spot-error');
    expect(screen.getByText('A replacement has been confirmed')).toBeOnTheScreen();
    fireEvent.press(screen.getByTestId('keep-spot-cancel'));
    expect(screen.getByTestId('pod-details-screen')).toBeOnTheScreen();
  });

  // A free pod: Cancel Spot, never Backout — and back to an instant Join after.
  it('cancels a free spot, joins again and cancels again', async () => {
    mockGraphql.mockImplementation((doc: unknown) =>
      doc === JoinFreePodDocument
        ? Promise.resolve({ joinFreePod: { id: 'p1' } })
        : Promise.reject(new Error('offline')),
    );
    const refetch = jest.fn().mockResolvedValue(undefined);
    const joined = { is_member: true, can_join: false, can_backout: false, can_cancel_spot: true };
    mockedPod.mockReturnValue({
      ...podData,
      refetch,
      membershipState: joined,
      savedInitially: false,
      isLoading: false,
    });
    const view = renderWithProviders(<PodDetailsScreen />);
    expect(screen.queryByTestId('pod-backout')).toBeNull();
    fireEvent.press(screen.getByTestId('pod-cancel-spot'));
    expect(screen.getByTestId('cancel-spot-dialog')).toBeOnTheScreen();
    refetch.mockClear();
    fireEvent.press(screen.getByTestId('cancel-spot-confirm'));
    await waitFor(() => expect(mockCancelSpot).toHaveBeenCalledWith('p1'));
    await waitFor(() => expect(refetch).toHaveBeenCalled());
    expect(mockBackout).not.toHaveBeenCalled();

    // The refetch answers "not a member, can join" — the Join CTA is back.
    mockedPod.mockReturnValue({
      ...podData,
      refetch,
      membershipState: { is_member: false, can_join: true },
      savedInitially: false,
      isLoading: false,
    });
    view.rerender(<PodDetailsScreen />);
    refetch.mockClear();
    fireEvent.press(screen.getByTestId('pod-book'));
    await waitFor(() => expect(refetch).toHaveBeenCalled());
    expect(mockGraphql).toHaveBeenCalledWith(
      JoinFreePodDocument,
      { podId: 'p1', referral: null, seats: 1 },
      { auth: true },
    );

    mockedPod.mockReturnValue({
      ...podData,
      refetch,
      membershipState: joined,
      savedInitially: false,
      isLoading: false,
    });
    view.rerender(<PodDetailsScreen />);
    fireEvent.press(screen.getByTestId('pod-cancel-spot'));
    fireEvent.press(screen.getByTestId('cancel-spot-confirm'));
    await waitFor(() => expect(mockCancelSpot).toHaveBeenCalledTimes(2));
  });

  it('tells the member inside the Cancel Spot confirm how many cancellations are left', () => {
    mockedPod.mockReturnValue({
      ...podData,
      membershipState: {
        is_member: true,
        can_join: false,
        can_backout: false,
        can_cancel_spot: true,
        spot_cancels_used: 2,
        spot_cancels_max: 3,
      },
      savedInitially: false,
      isLoading: false,
    });
    renderWithProviders(<PodDetailsScreen />);
    fireEvent.press(screen.getByTestId('pod-cancel-spot'));
    expect(screen.getByTestId('cancel-spot-limit-hint')).toHaveTextContent(
      /You can cancel your spot on this pod one more time\./,
    );
  });

  it('keeps the spot and asks nothing when the Cancel Spot confirm is backed out of', () => {
    mockedPod.mockReturnValue({
      ...podData,
      membershipState: {
        is_member: true,
        can_join: false,
        can_backout: false,
        can_cancel_spot: true,
      },
      savedInitially: false,
      isLoading: false,
    });
    renderWithProviders(<PodDetailsScreen />);
    fireEvent.press(screen.getByTestId('pod-cancel-spot'));
    fireEvent.press(screen.getByTestId('cancel-spot-keep'));

    expect(screen.queryByTestId('cancel-spot-dialog')).toBeNull();
    expect(mockCancelSpot).not.toHaveBeenCalled();
    expect(screen.getByTestId('pod-cancel-spot')).toBeOnTheScreen();
  });

  it('names a checked-in refusal on the bar instead of the raw server text', async () => {
    mockCancelSpot.mockRejectedValueOnce(
      new ApiError('server words', 400, { code: 'ALREADY_CHECKED_IN' }),
    );
    mockedPod.mockReturnValue({
      ...podData,
      membershipState: {
        is_member: true,
        can_join: false,
        can_backout: false,
        can_cancel_spot: true,
      },
      savedInitially: false,
      isLoading: false,
    });
    renderWithProviders(<PodDetailsScreen />);
    fireEvent.press(screen.getByTestId('pod-cancel-spot'));
    fireEvent.press(screen.getByTestId('cancel-spot-confirm'));
    expect(await screen.findByTestId('pod-join-error')).toHaveTextContent(
      'You have already been checked in at this pod, so your spot can no longer be cancelled.',
    );
    expect(screen.queryByTestId('cancel-spot-dialog')).toBeNull();
  });

  it('shares the pod with the plain pod link when a tracked one cannot be minted', async () => {
    const spy = jest.spyOn(Share, 'share').mockResolvedValue({} as never);
    mockedPod.mockReturnValue({ ...podData, savedInitially: false, isLoading: false });
    renderWithProviders(<PodDetailsScreen />);
    fireEvent.press(screen.getByTestId('pod-share'));
    await waitFor(() =>
      expect(spy).toHaveBeenCalledWith({
        message: expect.stringContaining('/club/s/pod/pod-1'),
        title: 'Sunset Jam',
      }),
    );
    spy.mockRestore();
  });

  it('mirrors a like change to the Explore feed override', () => {
    mockedPod.mockReturnValue({ ...podData, savedInitially: false, isLoading: false });
    const { rerender } = renderWithProviders(<PodDetailsScreen />);
    // First settled render is skipped; a subsequent like change is mirrored.
    expect(useExploreStore.getState().likeOverride.p1).toBeUndefined();
    mockLiked = true;
    mockLikeCount = 4;
    rerender(<PodDetailsScreen />);
    expect(useExploreStore.getState().likeOverride.p1).toEqual({
      liked_by_me: true,
      like_count: 4,
    });
  });
});
