import { Linking } from 'react-native';
import { fireEvent, screen, waitFor, within } from '@testing-library/react-native';

import { MapEmbed } from '@/components/MapEmbed';
import { PodClubCard } from '@/components/details/PodClubCard';
import { PodInfo } from '@/components/details/PodInfo';
import { PodQuickStats } from '@/components/details/PodQuickStats';
import { BarLabel } from '@/components/details/BarLabel';
import { PodSchedule } from '@/components/details/PodSchedule';
import { PodShop } from '@/components/details/PodShop';
import { PodSocialBar } from '@/components/details/PodSocialBar';
import { renderWithProviders } from '@/utils/test-utils';

jest.mock('@/constants/config', () => ({ config: { googleMapApiKey: 'KEY' } }));

const future = (ms: number) => new Date(Date.now() + ms).toISOString();

/**
 * The join handler for pods that have no Join button to press.
 *
 * A physical pod never renders one, so a stub that RESOLVES would quietly pass
 * even if the button started appearing on the wrong pod mode. This rejects, so
 * that regression surfaces as a failure rather than as a green test.
 */
const neverJoined = () => Promise.reject(new Error('not a virtual pod'));

const overviewPod = {
  pod_title: 'Jam',
  host_names: ['Asha'],
  pod_mode: 'PHYSICAL',
  pod_attendees: ['u1', 'u2'],
  no_of_spots: 4,
  pod_hits: 8,
  pod_type: 'PAID',
  pod_amount: 199,
  pod_occurrence: 'ONE_TIME',
  pod_date_time: '2000-01-01T00:00:00.000Z',
};

describe('PodInfo', () => {
  it('renders the title, the host, the category and the fact chips', () => {
    renderWithProviders(
      <PodInfo pod={overviewPod as never} categoryCrumbs={['Sports', 'Racquet', 'Badminton']} />,
    );
    expect(screen.getByText('Jam')).toBeOnTheScreen();
    expect(screen.getByText('Hosted by Asha')).toBeOnTheScreen();
    // The pod's club category shows as a breadcrumb in the always-visible header.
    expect(screen.getByTestId('category-breadcrumb')).toHaveTextContent(
      'Sports › Racquet › Badminton',
    );
    // The chip row carries price · mode · when (the occurrence and view-count
    // chips were retired from the title block).
    expect(screen.getByTestId('pod-info-price-chip')).toHaveTextContent('₹199');
    expect(screen.getByTestId('pod-info-mode-chip')).toHaveTextContent('Physical');
    expect(screen.getByTestId('pod-info-time-chip')).toHaveTextContent('Pod expired');
    expect(screen.queryByText('8 views')).toBeNull();
  });

  it('handles free + host-less pods with a future date', () => {
    const pod = {
      ...overviewPod,
      host_names: [],
      no_of_spots: 0,
      pod_type: 'FREE',
      pod_date_time: future(5 * 24 * 60 * 60 * 1000),
    } as never;
    renderWithProviders(<PodInfo pod={pod as never} categoryCrumbs={[]} />);
    expect(screen.getByText('Free')).toBeOnTheScreen();
    expect(screen.queryByText(/Hosted by/)).toBeNull();
    expect(screen.getByText('5 days remaining')).toBeOnTheScreen();
  });
});

describe('PodQuickStats', () => {
  it('says who is going and the spots left, one of them in the singular', () => {
    const { rerender } = renderWithProviders(<PodQuickStats spotsTaken={2} spotsTotal={6} />);
    expect(screen.getByTestId('pod-info-attendees-stat')).toHaveTextContent('2 going · ');
    expect(screen.getByTestId('pod-info-spots-left-stat')).toHaveTextContent('4 spots left');
    rerender(<PodQuickStats spotsTaken={5} spotsTotal={6} />);
    expect(screen.getByTestId('pod-info-spots-left-stat')).toHaveTextContent('1 spot left');
  });

  it('claims no spots for a pod with no limit', () => {
    renderWithProviders(<PodQuickStats spotsTaken={3} spotsTotal={0} />);
    expect(screen.getByTestId('pod-info-attendees-stat')).toHaveTextContent('3 going');
    expect(screen.queryByTestId('pod-info-spots-left-stat')).toBeNull();
  });

  it('says how many joined, out of the capacity, once the pod is over', () => {
    const { rerender } = renderWithProviders(
      <PodQuickStats spotsTaken={1} spotsTotal={15} isExpired />,
    );
    expect(screen.getByTestId('pod-info-joined-stat')).toHaveTextContent('Joined 1 of 15');
    expect(screen.queryByTestId('pod-info-spots-left-stat')).toBeNull();
    // Nobody is checked in here, so the word is never "attended".
    expect(screen.queryByText(/attended/i)).toBeNull();
    // Never a capacity smaller than the seats taken, nor one the pod did not have.
    rerender(<PodQuickStats spotsTaken={6} spotsTotal={4} isExpired />);
    expect(screen.getByTestId('pod-info-joined-stat')).toHaveTextContent('Joined 6 of 6');
    rerender(<PodQuickStats spotsTaken={2} spotsTotal={0} isExpired />);
    expect(screen.getByTestId('pod-info-joined-stat')).toHaveTextContent('Joined 2');
  });
});

describe('PodSchedule', () => {
  it('warns first at an external venue, then shows what the host entered and a way to the map', () => {
    const spy = jest.spyOn(Linking, 'openURL').mockResolvedValue(true as never);
    const pod = {
      pod_mode: 'PHYSICAL',
      pod_date_time: '2026-06-02T13:30:00.000Z',
      pod_end_date_time: null,
      zone_name: 'South',
      host_venue: {
        name: 'Chai Courtyard',
        address: '7 Vibhuti Khand',
        landmark: 'By the mall',
        image_urls: [],
        maps_url: 'https://maps.test/chai',
      },
    } as never;
    renderWithProviders(
      <PodSchedule
        pod={pod}
        venue={null}
        location={null}
        onOpenVenue={jest.fn()}
        onJoinMeeting={neverJoined}
      />,
    );
    expect(screen.getByTestId('external-venue-notice')).toBeOnTheScreen();
    expect(screen.getByText('Chai Courtyard')).toBeOnTheScreen();
    expect(screen.getByText('7 Vibhuti Khand, By the mall')).toBeOnTheScreen();
    expect(screen.queryByTestId('pod-map-toggle')).toBeNull();
    fireEvent.press(screen.getByTestId('pod-host-venue-maps'));
    expect(spy).toHaveBeenCalledWith('https://maps.test/chai');
  });

  it('shows the meeting + join button for virtual pods', async () => {
    const spy = jest.spyOn(Linking, 'openURL').mockResolvedValue(true as never);
    const pod = {
      pod_mode: 'VIRTUAL',
      pod_date_time: '2026-06-02T13:30:00.000Z',
      pod_end_date_time: '2026-06-02T15:30:00.000Z',
      meeting_platform: 'GOOGLE_MEET',
      meeting_url: 'https://meet.example',
      meeting_notes: 'Bring a mic',
      zone_name: null,
    } as never;
    // The button never opens `pod.meeting_url` itself — it asks the server,
    // because that call is what marks the booking present (VIRTUAL_JOIN). The
    // stub stands in for that round trip and answers with the link.
    renderWithProviders(
      <PodSchedule
        pod={pod}
        venue={null}
        location={null}
        onOpenVenue={jest.fn()}
        onJoinMeeting={() => Promise.resolve('https://meet.example')}
      />,
    );
    expect(screen.getByTestId('pod-schedule-date')).toHaveTextContent(/ · Ends 09:00 PM$/);
    // A virtual pod shows how to join instead of a place + map.
    expect(screen.queryByTestId('pod-map-toggle')).toBeNull();
    expect(screen.queryByTestId('pod-venue-details')).toBeNull();
    expect(screen.getByText('Google Meet')).toBeOnTheScreen();
    expect(screen.getByText('Bring a mic')).toBeOnTheScreen();
    fireEvent.press(screen.getByTestId('pod-join-meeting'));
    await waitFor(() => expect(spy).toHaveBeenCalledWith('https://meet.example'));
    spy.mockRestore();
  });

  it('falls back to the join hint when there is no meeting link', () => {
    const pod = {
      pod_mode: 'VIRTUAL',
      pod_date_time: '2026-06-02T13:30:00.000Z',
      pod_end_date_time: null,
      meeting_platform: null,
      meeting_url: null,
      meeting_notes: null,
      zone_name: null,
    } as never;
    renderWithProviders(
      <PodSchedule
        pod={pod}
        venue={null}
        location={null}
        onOpenVenue={jest.fn()}
        onJoinMeeting={neverJoined}
      />,
    );
    expect(screen.getByText('Online')).toBeOnTheScreen();
    expect(
      screen.getByText('Meeting link will be visible after joining this pod.'),
    ).toBeOnTheScreen();
  });

  it('shows the venue, details link and map for physical pods', () => {
    const onOpenVenue = jest.fn();
    const venue = {
      id: 'v1',
      venue_name: 'Hall',
      address_line1: 'A1',
      address_line2: null,
      locality: 'Loc',
      city: 'City',
      state: 'ST',
      postal_code: '12345',
      country: 'IN',
      lat: 1.2,
      lng: 3.4,
    } as never;
    const pod = {
      pod_mode: 'PHYSICAL',
      pod_date_time: '2026-06-02T13:30:00.000Z',
      pod_end_date_time: null,
      zone_name: 'Z',
    } as never;
    renderWithProviders(
      <PodSchedule
        pod={pod}
        venue={venue}
        location={null}
        onOpenVenue={onOpenVenue}
        onJoinMeeting={neverJoined}
      />,
    );
    // The place row reads the venue's name, then its address, empty parts skipped.
    expect(screen.getByText('Hall')).toBeOnTheScreen();
    expect(screen.getByText('A1, Loc, City, ST, 12345, IN')).toBeOnTheScreen();
    // The day, then the whole date; no end is claimed for a pod that names none.
    expect(screen.getByText('Tuesday, 07:00 PM')).toBeOnTheScreen();
    expect(screen.getByTestId('pod-schedule-date')).not.toHaveTextContent(/Ends/);
    // The map folds out of the row, and folds back.
    expect(screen.queryByTestId('pod-map')).toBeNull();
    fireEvent.press(screen.getByTestId('pod-map-toggle'));
    expect(screen.getByTestId('pod-map')).toBeOnTheScreen();
    fireEvent.press(screen.getByTestId('pod-map-toggle'));
    expect(screen.queryByTestId('pod-map')).toBeNull();
    fireEvent.press(screen.getByTestId('pod-venue-details'));
    expect(onOpenVenue).toHaveBeenCalledWith('v1');
  });

  it('uses the location name when there is no venue, and a dash for neither', () => {
    const location = {
      id: 'l1',
      location_name: 'Town',
      location_pincode: '99',
      location_zones: [{ zone_name: 'Z', pincode: '88' }],
    } as never;
    const withLoc = { pod_mode: 'PHYSICAL', pod_date_time: null, zone_name: 'Z' } as never;
    const { rerender } = renderWithProviders(
      <PodSchedule
        pod={withLoc}
        venue={null}
        location={location}
        onOpenVenue={jest.fn()}
        onJoinMeeting={neverJoined}
      />,
    );
    expect(screen.getByText('Town')).toBeOnTheScreen();

    const bare = { pod_mode: 'PHYSICAL', pod_date_time: null, zone_name: null } as never;
    rerender(
      <PodSchedule
        pod={bare}
        venue={null}
        location={null}
        onOpenVenue={jest.fn()}
        onJoinMeeting={neverJoined}
      />,
    );
    expect(screen.getByText('—')).toBeOnTheScreen();
  });
});

describe('PodSocialBar', () => {
  it('renders both states and fires the callbacks', () => {
    const onToggleLike = jest.fn();
    const onOpenComments = jest.fn();
    const { rerender } = renderWithProviders(
      <PodSocialBar
        liked
        likeCount={5}
        commentCount={2}
        onToggleLike={onToggleLike}
        onOpenComments={onOpenComments}
      />,
    );
    expect(screen.getByText('Liked · 5')).toBeOnTheScreen();
    fireEvent.press(screen.getByTestId('pod-like-btn'));
    fireEvent.press(screen.getByTestId('pod-comment-btn'));
    expect(onToggleLike).toHaveBeenCalled();
    expect(onOpenComments).toHaveBeenCalled();

    rerender(
      <PodSocialBar
        liked={false}
        likeCount={0}
        commentCount={0}
        onToggleLike={onToggleLike}
        onOpenComments={onOpenComments}
      />,
    );
    expect(screen.getByText('Like · 0')).toBeOnTheScreen();
  });
});

describe('PodShop', () => {
  // Four products exercise every image/stock/price fallback branch:
  //  1 image_url set; 2 image_url empty → images[0]; 3 images empty → icon +
  //  available_count null → quantity; 4 images null → icon + all-null → 0.
  const products = [
    {
      product_id: '1',
      product_name: 'Tee',
      image_url: 'http://x/i.png',
      images: [],
      unit_cost: 100,
      available_count: 5,
      quantity: 0,
      total_cost: 0,
    },
    {
      product_id: '2',
      product_name: 'Cap',
      image_url: '',
      images: ['http://y/c.png'],
      unit_cost: 50,
      available_count: 3,
      quantity: 0,
      total_cost: 0,
    },
    {
      product_id: '3',
      product_name: 'Mug',
      image_url: '',
      images: [],
      unit_cost: 20,
      available_count: null,
      quantity: 7,
      total_cost: 0,
    },
    {
      product_id: '4',
      product_name: 'Pin',
      image_url: '',
      images: null,
      unit_cost: null,
      available_count: null,
      quantity: null,
      total_cost: 0,
    },
  ];
  const podWith = (list = products) =>
    ({ products_enabled: true, product_requests: list }) as never;

  it('lists real products with image/stock/price fallbacks and a zero total', () => {
    renderWithProviders(
      <PodShop pod={podWith()} selectedProducts={{}} onSelectionChange={jest.fn()} />,
    );
    expect(screen.getByText('Available')).toBeOnTheScreen();
    expect(screen.getByText('Tee')).toBeOnTheScreen();
    expect(screen.getByText('Available 5')).toBeOnTheScreen();
    // Unpicked rows show the plain unit price (no "+" line-total preview).
    expect(screen.getByText('₹100')).toBeOnTheScreen();
    expect(screen.getByText('Cap')).toBeOnTheScreen();
    // available_count null falls back to quantity; all-null → 0.
    expect(screen.getByText('Available 7')).toBeOnTheScreen();
    expect(screen.getByText('Available 0')).toBeOnTheScreen();
    // Nothing picked yet → neutral caption + ₹0 running total (and the ₹0 price
    // on the all-null product).
    expect(screen.getByText('Selected product total')).toBeOnTheScreen();
    expect(screen.getAllByText('₹0').length).toBeGreaterThan(0);
    // In-stock rows offer Add to cart; the out-of-stock row (max 0) hides it.
    expect(screen.getByTestId('pod-shop-add-1')).toBeOnTheScreen();
    expect(screen.queryByTestId('pod-shop-add-4')).toBeNull();
  });

  it('keeps the products in their own scrolling box so a big shop never stretches the page', () => {
    renderWithProviders(
      <PodShop pod={podWith()} selectedProducts={{}} onSelectionChange={jest.fn()} />,
    );
    const box = screen.getByTestId('pod-shop-products');
    expect(box).toHaveProp('nestedScrollEnabled', true);
    expect(within(box).getByTestId('pod-shop-row-1')).toBeOnTheScreen();
    // The running total stays outside the box, always in view.
    expect(within(box).queryByTestId('pod-shop-total')).toBeNull();
    expect(screen.getByTestId('pod-shop-total')).toBeOnTheScreen();
  });

  it('adds a product from its Add to cart button (row press never toggles)', () => {
    const onSelectionChange = jest.fn();
    renderWithProviders(
      <PodShop pod={podWith()} selectedProducts={{}} onSelectionChange={onSelectionChange} />,
    );
    // The whole-card tap is gone — pressing the row is inert.
    fireEvent.press(screen.getByTestId('pod-shop-row-1'));
    expect(onSelectionChange).not.toHaveBeenCalled();
    fireEvent.press(screen.getByTestId('pod-shop-add-1'));
    expect(onSelectionChange).toHaveBeenCalledWith({ '1': 1 });
  });

  it('shows steppers for a picked product and increments within stock', () => {
    const onSelectionChange = jest.fn();
    renderWithProviders(
      <PodShop
        pod={podWith()}
        selectedProducts={{ '1': 2 }}
        onSelectionChange={onSelectionChange}
      />,
    );
    expect(screen.getByTestId('pod-shop-qty-1')).toHaveTextContent('2');
    expect(screen.getByText('+₹200')).toBeOnTheScreen();
    // 1 product picked → singular caption + line total in the footer.
    expect(screen.getByText('1 product selected')).toBeOnTheScreen();
    expect(screen.getByText('₹200')).toBeOnTheScreen();
    fireEvent.press(screen.getByTestId('pod-shop-inc-1'));
    expect(onSelectionChange).toHaveBeenCalledWith({ '1': 3 });
    fireEvent.press(screen.getByTestId('pod-shop-dec-1'));
    expect(onSelectionChange).toHaveBeenCalledWith({ '1': 1 });
  });

  it('removes a product when decremented to zero', () => {
    const onSelectionChange = jest.fn();
    renderWithProviders(
      <PodShop
        pod={podWith()}
        selectedProducts={{ '1': 1 }}
        onSelectionChange={onSelectionChange}
      />,
    );
    fireEvent.press(screen.getByTestId('pod-shop-dec-1'));
    expect(onSelectionChange).toHaveBeenCalledWith({});
  });

  it('swaps the Add to cart button for the stepper once a product is picked', () => {
    const onSelectionChange = jest.fn();
    renderWithProviders(
      <PodShop
        pod={podWith()}
        selectedProducts={{ '2': 1 }}
        onSelectionChange={onSelectionChange}
      />,
    );
    expect(screen.queryByTestId('pod-shop-add-2')).toBeNull();
    expect(screen.getByTestId('pod-shop-qty-2')).toHaveTextContent('1');
    // Pressing the picked row is inert too — only the steppers change quantity.
    fireEvent.press(screen.getByTestId('pod-shop-row-2'));
    expect(onSelectionChange).not.toHaveBeenCalled();
  });

  it('disables the increment at max stock and shows a plural caption', () => {
    renderWithProviders(
      <PodShop
        pod={podWith()}
        selectedProducts={{ '1': 5, '2': 1 }}
        onSelectionChange={jest.fn()}
      />,
    );
    // Product 1 is at its available_count (5) → the + button is disabled.
    expect(screen.getByTestId('pod-shop-inc-1').props['aria-disabled']).toBe(true);
    // Product 2 (qty 1 of 3) is still below stock → + stays enabled.
    expect(screen.getByTestId('pod-shop-inc-2').props['aria-disabled']).toBe(false);
    // Two products picked → plural caption.
    expect(screen.getByText('2 products selected')).toBeOnTheScreen();
  });

  it('drops its own title and card inside the Pod Shop | Pod Rent card', () => {
    renderWithProviders(
      <PodShop pod={podWith()} selectedProducts={{}} onSelectionChange={jest.fn()} embedded />,
    );
    expect(screen.queryByText('Pod Shop')).toBeNull();
    expect(screen.getByTestId('pod-shop')).toHaveStyle({ marginLeft: 0, paddingTop: 0 });
    expect(screen.getByText('Tee')).toBeOnTheScreen();
  });

  it('shows the empty state when there are no products', () => {
    const pod = { products_enabled: false, product_requests: [] } as never;
    renderWithProviders(<PodShop pod={pod} selectedProducts={{}} onSelectionChange={jest.fn()} />);
    expect(screen.getByTestId('pod-shop-empty')).toBeOnTheScreen();
    expect(screen.getByText('Closed')).toBeOnTheScreen();
    expect(screen.queryByTestId('pod-shop-total')).toBeNull();
  });

  it('becomes a read-only "What was on offer" once the pod is over', () => {
    renderWithProviders(
      <PodShop
        pod={podWith()}
        selectedProducts={{ '1': 3 }}
        onSelectionChange={jest.fn()}
        isExpired
      />,
    );
    expect(screen.getByText('What was on offer')).toBeOnTheScreen();
    expect(screen.queryByText('Pod Shop')).toBeNull();
    // Names and the price of one stay; the details are still there to read.
    expect(screen.getByText('Tee')).toBeOnTheScreen();
    expect(screen.getByText('₹100')).toBeOnTheScreen();
    expect(screen.queryByText('+₹300')).toBeNull();
    expect(screen.getByTestId('pod-shop-info-1')).toBeOnTheScreen();
    // No stock, no open/closed chip, nothing to add or take out, no total.
    expect(screen.queryByText(/Available/)).toBeNull();
    expect(screen.queryByText('Closed')).toBeNull();
    expect(screen.queryByTestId('pod-shop-add-2')).toBeNull();
    expect(screen.queryByTestId('pod-shop-dec-1')).toBeNull();
    expect(screen.queryByTestId('pod-shop-total')).toBeNull();
    expect(screen.queryByText('Selected product total')).toBeNull();
  });

  it('does not call a past pod’s shop "currently closed"', () => {
    renderWithProviders(
      <PodShop
        pod={podWith()}
        selectedProducts={{}}
        onSelectionChange={jest.fn()}
        readOnly
        isExpired
      />,
    );
    expect(screen.queryByTestId('pod-shop-closed-note')).toBeNull();
  });

  it('is read-only when the shop is closed (no selecting, no steppers, closed note)', () => {
    const onSelectionChange = jest.fn();
    renderWithProviders(
      <PodShop
        pod={podWith()}
        selectedProducts={{}}
        onSelectionChange={onSelectionChange}
        readOnly
      />,
    );
    // Products are still visible (name + price + info icon), but not selectable —
    // the Add to cart button is hidden on read-only rows.
    expect(screen.getByText('Tee')).toBeOnTheScreen();
    expect(screen.getByTestId('pod-shop-info-1')).toBeOnTheScreen();
    expect(screen.queryByTestId('pod-shop-add-1')).toBeNull();
    fireEvent.press(screen.getByTestId('pod-shop-row-1'));
    expect(onSelectionChange).not.toHaveBeenCalled();
    // The selection total is replaced by a shop-closed note (the "already booked"
    // message lives on the Join button only, never on the shop).
    expect(screen.getByTestId('pod-shop-closed-note')).toBeOnTheScreen();
    expect(screen.queryByTestId('pod-shop-total')).toBeNull();
    expect(screen.queryByTestId('pod-shop-qty-1')).toBeNull();
  });
});

describe('BarLabel', () => {
  it('stands on its value alone when there is nothing to say above it', () => {
    renderWithProviders(<BarLabel value="Your pod" valueTestID="bar-value" />);
    expect(screen.getByTestId('bar-value')).toHaveTextContent('Your pod');
    expect(screen.queryByText('Price')).toBeNull();
  });

  it('lets a price with venue charges wrap onto further lines, a title never', () => {
    renderWithProviders(
      <>
        <BarLabel caption="Price" value="₹499 + ₹100" emphasis="price" valueTestID="bar-price" />
        <BarLabel value="Booked" valueTestID="bar-title" />
      </>,
    );
    expect(screen.getByTestId('bar-price').props.numberOfLines).toBe(3);
    expect(screen.getByTestId('bar-title').props.numberOfLines).toBe(1);
  });
});

describe('PodSchedule without a map', () => {
  it('offers no Map link when there is no place to look up', () => {
    const pod = { pod_mode: 'PHYSICAL', pod_date_time: null, zone_name: null } as never;
    renderWithProviders(
      <PodSchedule
        pod={pod}
        venue={null}
        location={null}
        onOpenVenue={jest.fn()}
        onJoinMeeting={neverJoined}
      />,
    );
    expect(screen.queryByTestId('pod-map-toggle')).toBeNull();
  });
});

describe('MapEmbed', () => {
  it('renders the embed and opens external maps', () => {
    const spy = jest.spyOn(Linking, 'openURL').mockResolvedValue(true as never);
    renderWithProviders(<MapEmbed query="Delhi, India" />);
    expect(screen.getByTestId('pod-map')).toBeOnTheScreen();
    fireEvent.press(screen.getByTestId('map-open-external'));
    expect(spy).toHaveBeenCalled();
    spy.mockRestore();
  });

  it('renders nothing without a query', () => {
    renderWithProviders(<MapEmbed query="" />);
    expect(screen.queryByTestId('pod-map')).toBeNull();
  });
});

describe('PodClubCard', () => {
  it('shows the club cover, name, description and opens the club', () => {
    const onOpenClub = jest.fn();
    renderWithProviders(
      <PodClubCard
        club={{
          club_id: 'c1',
          club_name: 'Jazz Club',
          club_description: 'Live jazz every weekend',
          club_feature_images_and_videos: [{ url: 'http://x/logo.jpg' }],
          category_id: null,
          super_category_id: null,
          club_admins: [],
        }}
        onOpenClub={onOpenClub}
      />,
    );
    expect(screen.getByText('Jazz Club')).toBeOnTheScreen();
    expect(screen.getByText('Live jazz every weekend')).toBeOnTheScreen();
    fireEvent.press(screen.getByTestId('pod-view-club'));
    expect(onOpenClub).toHaveBeenCalled();
  });

  it('is the name on the accent for a club with no cover and no description', () => {
    renderWithProviders(
      <PodClubCard
        club={{
          club_id: 'c2',
          club_name: 'beats',
          club_description: null,
          club_feature_images_and_videos: [{ url: '' }],
          category_id: null,
          super_category_id: null,
          club_admins: [],
        }}
        onOpenClub={jest.fn()}
      />,
    );
    expect(screen.getByRole('button', { name: 'beats, View club' })).toBeOnTheScreen();
    expect(screen.queryByText('Live jazz every weekend')).toBeNull();
  });
});
