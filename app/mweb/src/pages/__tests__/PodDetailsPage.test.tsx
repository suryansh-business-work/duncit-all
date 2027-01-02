import '@testing-library/jest-dom/vitest';
import type { ReactElement } from 'react';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { MockedProvider } from '@apollo/client/testing/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

// --- router mocks -------------------------------------------------------
const navigate = vi.fn();
let routeParams: Record<string, string> = { clubSlug: 'my-club', podSlug: 'my-pod' };
const searchParams = new URLSearchParams('ref=REF123');
vi.mock('react-router', async (importOriginal) => ({
  // Spread, not replace: a factory mock IS the module, so every export it does
  // not name arrives as undefined — which is how useSearchParams became 'No
  // export is defined on the mock' the day a shared component started paging
  // through the URL.
  ...(await importOriginal<typeof import('react-router')>()),
  useNavigate: () => navigate,
  useParams: () => routeParams,
  useSearchParams: () => [searchParams],
}));

// --- hook mocks ---------------------------------------------------------
const setMode = vi.fn();
const openPodPicker = vi.fn();
vi.mock('../../hooks/usePricing', () => ({
  usePricing: () => ({
    compute: (n: number) => ({ total: n }),
    format: (n: number) => `Rs ${n}`,
    currency: 'Rs',
  }),
}));
vi.mock('../../hooks/useFeatureFlag', () => ({
  useFeatureFlag: () => true,
}));
vi.mock('../../StudioModeContext', () => ({
  useStudioMode: () => ({ setMode }),
}));
vi.mock('../../components/status-upload/StatusUploadProvider', () => ({
  useStatusUpload: () => ({ openPodPicker }),
}));

// usePodDetailActions / usePodProductSelection return mutable objects so
// individual tests can flip flags (snack, dialogs open, etc.).
const actions = {
  displaySaved: false,
  savePending: false,
  onToggleSave: vi.fn(),
  onShare: vi.fn(),
  joinState: { loading: false },
  backoutState: { loading: false },
  cancelBackoutState: { loading: false },
  cancelSpotState: { loading: false },
  cancelSpotOpen: false,
  setCancelSpotOpen: vi.fn(),
  onConfirmCancelSpot: vi.fn(),
  onJoinFree: vi.fn(),
  setBackoutOpen: vi.fn(),
  openKeepSpot: vi.fn(),
  onPaidCheckout: vi.fn(),
  onCopyReferral: vi.fn(),
  snack: null as string | null,
  setSnack: vi.fn(),
  backoutOpen: false,
  onConfirmBackout: vi.fn(),
  keepSpotOpen: false,
  setKeepSpotOpen: vi.fn(),
  keepSpotError: null,
  onConfirmKeepSpot: vi.fn(),
  confettiOpen: false,
  setConfettiOpen: vi.fn(),
};
vi.mock('../pod-details-page/usePodDetailActions', () => ({
  usePodDetailActions: () => actions,
}));
const productSelection = {
  selectedProductList: [],
  selectedProducts: {},
  setSelectedProducts: vi.fn(),
  selectedProductTotal: 0,
  setVariantQuantity: vi.fn(),
};
vi.mock('../pod-details-page/usePodProductSelection', () => ({
  usePodProductSelection: () => productSelection,
}));

// --- child component mocks ---------------------------------------------
vi.mock('../pod-details-page/PodHero', () => ({
  default: ({ title, onBack, onToggleSave, onShare }: any) => (
    <div data-testid="hero">
      <span>{title}</span>
      <button onClick={onBack}>back</button>
      <button onClick={onToggleSave}>toggle-save</button>
      <button onClick={onShare}>share</button>
    </div>
  ),
}));
vi.mock('../pod-details-page/PodOverview', () => ({
  default: ({ pod, onAddStatus }: any) => (
    <button onClick={onAddStatus} title={pod.host_names.join()}>
      add-status
    </button>
  ),
}));
vi.mock('../pod-details-page/PodCommercePreview', () => ({
  default: ({ onVariantQuantity, isExpired }: any) => (
    <button
      data-expired={String(isExpired)}
      onClick={() =>
        onVariantQuantity(
          { product_id: 'prod1', product_name: 'Widget', image_url: 'img' },
          { id: 'v1', label: 'S', image_url: '', unit_cost: 5, max: 3 },
          2,
        )
      }
    >
      commerce
    </button>
  ),
}));
vi.mock('../pod-details-page/StickyPodActionPanel', () => ({
  default: ({ onGoToDashboard, onCancelSpot, onPaidCheckout }: any) => (
    <>
      <button onClick={onGoToDashboard}>go-dashboard</button>
      <button onClick={onCancelSpot}>cancel-spot</button>
      <button onClick={onPaidCheckout}>book-paid</button>
    </>
  ),
}));
vi.mock('../pod-details-page/PodDetailAccordions', () => ({
  default: ({ children }: any) => <div data-testid="accordions">{children}</div>,
}));
vi.mock('../../components/chat-preview/ChatPreviewCard', () => ({
  default: ({ kind, id, isExpired }: { kind: string; id: string; isExpired?: boolean }) => (
    <div data-expired={String(isExpired)}>{`chat:${kind}:${id}`}</div>
  ),
}));
vi.mock('../../components/booking-terms/ScheduleChangeCard', () => ({
  default: ({ podId, onAnswered }: { podId: string; onAnswered: () => Promise<unknown> }) => (
    <button onClick={() => onAnswered().catch(() => undefined)}>{`moved:${podId}`}</button>
  ),
}));
vi.mock('../pod-details-page/PodSocialBar', () => ({
  default: () => <div data-testid="social" />,
}));
vi.mock('../pod-details-page/BackoutConfirmDialog', () => ({
  default: ({ open }: any) => (open ? <div>backout-dialog</div> : null),
}));
vi.mock('../pod-details-page/KeepSpotDialog', () => ({
  default: ({ open }: any) => (open ? <div>keep-dialog</div> : null),
}));
vi.mock('../pod-details-page/CancelSpotDialog', () => ({
  default: ({ open }: any) => (open ? <div>cancel-spot-dialog</div> : null),
}));
vi.mock('../../components/pod-details/PodMapSection', () => ({
  default: ({ children }: any) => <div data-testid="map">{children}</div>,
}));
vi.mock('../../components/ads/AdSlot', () => ({
  default: () => <div data-testid="ad" />,
}));
vi.mock('../../components/ConfettiOverlay', () => ({
  default: ({ open }: any) => (open ? <div>confetti</div> : null),
}));

import PodDetailsPage from '../PodDetailsPage';
import { POD_ID_BY_SLUGS, POD_DETAILS, POD_PEOPLE } from '../pod-details-page/queries';

const slugMock = (id: string | null) => ({
  request: { query: POD_ID_BY_SLUGS, variables: { clubSlug: 'my-club', podSlug: 'my-pod' } },
  result: {
    data: { podBySlugs: id ? { id, pod_id: 'PUB1', club_slug: 'my-club' } : null },
  },
});

const podData = {
  pod: {
    id: 'pod1',
    pod_id: 'PUB1',
    pod_title: 'Sunset Yoga',
    pod_hashtag: ['yoga', 'chill'],
    pod_images_and_videos: [{ url: 'u', type: 'image' }],
    pod_hosts_id: ['u1'],
    host_names: ['Host A'],
    pod_attendees: ['u2'],
    pod_date_time: '2999-01-01T10:00:00.000Z',
    pod_type: 'FREE',
    club_id: 'club1',
    club_slug: 'my-club',
    location_id: 'loc1',
    venue_id: 'ven1',
    product_requests: [{ product_id: 'prod1', product_name: 'Widget', image_url: 'i' }],
    like_count: 3,
    liked_by_me: true,
    comment_count: 1,
  },
  podMembershipState: {
    pod_id: 'PUB1',
    is_member: false,
    backout_attempts_max: 3,
    backout_attempts_used: 1,
    backout_deduction_pct: 10,
    backout_refund_amount: 90,
  },
  clubs: [{ id: 'club1', club_id: 'C1', club_name: 'Club One', super_category_id: 's1', category_id: 'cat1' }],
  categories: [
    { id: 's1', name: 'Sports', level: 'SUPER_CATEGORY', parent_id: null },
    { id: 'cat1', name: 'Yoga', level: 'CATEGORY', parent_id: 's1' },
  ],
  locations: [{ id: 'loc1', location_name: 'Pune', location_zones: [] }],
  publicVenues: [{ id: 'ven1', venue_name: 'The Hall', lat: 1, lng: 2 }],
  publicHosts: [{ id: 'h1', user_id: 'u1', full_name: 'Host A', passport_photo_url: 'p' }],
  me: { user_id: 'u1', saved_pod_ids: ['pod1'] },
};

const detailsMock = {
  request: { query: POD_DETAILS, variables: { id: 'pod1' } },
  result: { data: podData },
};
const peopleMock = {
  request: { query: POD_PEOPLE, variables: { ids: ['u1', 'u2'] } },
  result: {
    data: {
      publicUsersByIds: [
        { user_id: 'u1', full_name: 'Host A', profile_photo: 'pp1' },
        { user_id: 'u2', full_name: 'Attendee B', profile_photo: 'pp2' },
      ],
    },
  },
};

const setup = (mocks: unknown[], ui: ReactElement = <PodDetailsPage />) =>
  render(
    <MockedProvider mockLinkDefaultOptions={{ delay: 0 }} mocks={mocks as never}>
      {ui}
    </MockedProvider>,
  );

beforeEach(() => {
  routeParams = { clubSlug: 'my-club', podSlug: 'my-pod' };
  actions.snack = null;
  actions.backoutOpen = false;
  actions.keepSpotOpen = false;
  actions.cancelSpotOpen = false;
  actions.confettiOpen = false;
});
afterEach(() => {
  vi.clearAllMocks();
});

describe('PodDetailsPage', () => {
  it('renders the skeleton while the slug query is loading', () => {
    const { container } = setup([slugMock('pod1'), detailsMock, peopleMock]);
    // Skeleton renders MUI Skeleton pulse elements before data resolves.
    expect(container.querySelector('.MuiSkeleton-root')).toBeTruthy();
  });

  it('renders the populated pod once all data resolves', async () => {
    setup([slugMock('pod1'), detailsMock, peopleMock]);
    expect(await screen.findByText('Sunset Yoga')).toBeInTheDocument();
    // The title block names the host, as the app does.
    expect(screen.getByText('add-status')).toHaveAttribute('title', 'Host A');
    expect(screen.getByTestId('accordions')).toBeInTheDocument();
    expect(screen.getByTestId('social')).toBeInTheDocument();
    expect(screen.getByTestId('map')).toBeInTheDocument();
    // hashtags rendered
    expect(screen.getByText('#yoga')).toBeInTheDocument();
    expect(screen.getByText('#chill')).toBeInTheDocument();
    // products visible -> commerce preview present
    expect(screen.getByText('commerce')).toBeInTheDocument();
    // The pod's chat sits at the foot of its details, for this pod's room.
    expect(screen.getByText('chat:POD:pod1')).toBeInTheDocument();
  });

  describe('the venue booking agreed for the pod', () => {
    /** The agreement as the server sends it to a venue's owner, who is not the pod's host. */
    const agreement = {
      __typename: 'VenueAgreementView',
      agreement_no: 'DA-2026-00042',
      agreed_at: '2026-12-02T06:30:00.000Z',
      auto_accepted: false,
      side: 'HOST',
      model: 'FLAT',
      rate: 7000,
      venue_min_guests: 0,
      venue_total: 7700,
      ticket_price: 500,
      min_paid_guests: 8,
      confirm_at_paid_guests: 8,
      max_paid_guests: 19,
      booking_cutoff_at: '2026-12-04T12:30:00.000Z',
      payout_min: 916,
      payout_max: 2136,
      outcome: null,
      pdf_url: 'https://api.duncit.com/agreements/DA-2026-00042.pdf?sig=abc',
    };

    it('shows whoever was sent one the terms and the contract, under the map card', async () => {
      const agreed = { ...podData, pod: { ...podData.pod, my_venue_agreement: agreement } };
      setup([slugMock('pod1'), { ...detailsMock, result: { data: agreed } }, peopleMock]);
      const region = await screen.findByRole('region', { name: 'Terms agreed' });
      expect(screen.getByTestId('map').compareDocumentPosition(region) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
      const card = within(region);
      expect(card.getByTestId('offer-payout-cards')).toHaveAttribute('aria-label', '₹916 min / ₹2,136 max');
      expect(card.getByRole('link', { name: 'View contract (PDF)' })).toHaveAttribute('href', agreement.pdf_url);
    });

    it('shows nothing of it to anyone who was sent none', async () => {
      setup([slugMock('pod1'), detailsMock, peopleMock]);
      expect(await screen.findByText('Sunset Yoga')).toBeInTheDocument();
      expect(screen.queryByRole('region', { name: 'Terms agreed' })).not.toBeInTheDocument();
    });
  });

  it('reads the pod again once a guest answers a changed plan', async () => {
    const left = { ...podData, pod: { ...podData.pod, pod_title: 'Sunset Yoga, one spot freed' } };
    setup([slugMock('pod1'), detailsMock, peopleMock, { ...detailsMock, result: { data: left } }]);
    fireEvent.click(await screen.findByText('moved:pod1'));
    expect(await screen.findByText('Sunset Yoga, one spot freed')).toBeInTheDocument();
  });

  it('offers a visitor who is not signed in no choice on a changed plan', async () => {
    setup([slugMock('pod1'), { ...detailsMock, result: { data: { ...podData, me: null } } }, peopleMock]);
    expect(await screen.findByText('Sunset Yoga')).toBeInTheDocument();
    expect(screen.queryByText('moved:pod1')).toBeNull();
  });

  it.each([
    // Started an hour ago, still running: it can be booked, so nothing reads as past.
    ['ongoing', -1, 1, 'false'],
    ['ended', -3, -1, 'true'],
  ])('tells the stats, the shop and the chat whether the pod is over (%s)', async (_label, startHours, endHours, expected) => {
    const at = (hours: number) => new Date(Date.now() + hours * 3_600_000).toISOString();
    const timed = {
      ...detailsMock,
      result: {
        data: { ...podData, pod: { ...podData.pod, pod_date_time: at(startHours), pod_end_date_time: at(endHours) } },
      },
    };
    setup([slugMock('pod1'), timed, peopleMock]);
    expect(await screen.findByText('Sunset Yoga')).toBeInTheDocument();
    expect(screen.getByTestId('pod-quick-stats')).toHaveTextContent(expected === 'true' ? 'Joined' : 'going');
    expect(screen.getByText('commerce')).toHaveAttribute('data-expired', expected);
    expect(screen.getByText('chat:POD:pod1')).toHaveAttribute('data-expired', expected);
  });

  it('wires hero + panel + overview callbacks', async () => {
    setup([slugMock('pod1'), detailsMock, peopleMock]);
    await screen.findByText('Sunset Yoga');

    fireEvent.click(screen.getByText('back'));
    expect(navigate).toHaveBeenCalledWith(-1);

    fireEvent.click(screen.getByText('toggle-save'));
    expect(actions.onToggleSave).toHaveBeenCalled();

    fireEvent.click(screen.getByText('add-status'));
    expect(openPodPicker).toHaveBeenCalledWith('pod1');

    fireEvent.click(screen.getByText('commerce'));
    expect(productSelection.setVariantQuantity).toHaveBeenCalledWith(
      expect.objectContaining({ pod_id: 'pod1', product_id: 'prod1', variant_id: 'v1' }),
      2,
    );

    fireEvent.click(screen.getByText('go-dashboard'));
    expect(setMode).toHaveBeenCalledWith('HOST');
    expect(navigate).toHaveBeenCalledWith('/host/pods');

    fireEvent.click(screen.getByText('cancel-spot'));
    expect(actions.setCancelSpotOpen).toHaveBeenCalledWith(true);

    fireEvent.click(screen.getByText('Contact support about this pod'));
    expect(navigate).toHaveBeenCalledWith(
      expect.stringContaining('/support/tickets?category=BOOKING&podId=pod1'),
    );
  });

  it('shows the snack alert and open dialogs when actions signal them', async () => {
    actions.snack = 'Joined!';
    actions.backoutOpen = true;
    actions.keepSpotOpen = true;
    actions.cancelSpotOpen = true;
    actions.confettiOpen = true;
    setup([slugMock('pod1'), detailsMock, peopleMock]);
    expect(await screen.findByText('Joined!')).toBeInTheDocument();
    expect(screen.getByText('backout-dialog')).toBeInTheDocument();
    expect(screen.getByText('keep-dialog')).toBeInTheDocument();
    expect(screen.getByText('cancel-spot-dialog')).toBeInTheDocument();
    expect(screen.getByText('confetti')).toBeInTheDocument();
  });

  it('shows the error alert when the details query fails', async () => {
    setup([
      slugMock('pod1'),
      { request: { query: POD_DETAILS, variables: { id: 'pod1' } }, error: new Error('boom') },
      peopleMock,
    ]);
    expect(await screen.findByText('boom')).toBeInTheDocument();
  });

  it('shows "Pod not found" when the slug does not resolve', async () => {
    setup([slugMock(null)]);
    expect(await screen.findByText('Pod not found.')).toBeInTheDocument();
  });

  // A dropped or refused slug request left `id` empty with no error on
  // POD_DETAILS, so the page said the pod did not exist — the one reading a
  // visitor cannot act on, and the one that hid the real failure.
  it('reports the slug query failing instead of calling the pod missing', async () => {
    setup([
      {
        request: { query: POD_ID_BY_SLUGS, variables: { clubSlug: 'my-club', podSlug: 'my-pod' } },
        error: new Error('Unable to connect to server.'),
      },
    ]);
    expect(await screen.findByText('Unable to connect to server.')).toBeInTheDocument();
    expect(screen.queryByText('Pod not found.')).not.toBeInTheDocument();
  });

  it('books a pod with no place charges straight away', async () => {
    setup([slugMock('pod1'), detailsMock, peopleMock]);
    await screen.findByText('Sunset Yoga');
    fireEvent.click(screen.getByText('book-paid'));
    expect(actions.onPaidCheckout).toHaveBeenCalledTimes(1);
    expect(screen.queryByTestId('place-charges-dialog')).not.toBeInTheDocument();
  });

  it('asks the member to accept the place charges before Book goes ahead', async () => {
    const withCharges = {
      ...detailsMock,
      result: {
        data: { ...podData, pod: { ...podData.pod, place_charges: [{ label: 'Entry', amount: 150, note: null }] } },
      },
    };
    setup([slugMock('pod1'), withCharges, peopleMock]);
    await screen.findByText('Sunset Yoga');
    fireEvent.click(screen.getByText('book-paid'));
    expect(actions.onPaidCheckout).not.toHaveBeenCalled();
    const dialog = screen.getByTestId('place-charges-dialog');
    expect(dialog).toHaveTextContent('Entry');
    expect(dialog).toHaveTextContent('Rs150.00');
    fireEvent.click(screen.getByTestId('place-charges-dialog-confirm'));
    expect(actions.onPaidCheckout).toHaveBeenCalledTimes(1);
  });
});
