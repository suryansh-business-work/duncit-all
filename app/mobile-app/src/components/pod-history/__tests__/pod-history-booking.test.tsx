import { fireEvent, screen } from '@testing-library/react-native';
import { Linking, StyleSheet } from 'react-native';

import { PodHistoryDetails, PodHistorySections } from '@/components/pod-history';
import { BookingFacts } from '@/components/pod-history/PodHistoryDetails/BookingFacts';
import { PodHistoryNextCard } from '@/components/pod-history/PodHistoryNextCard';
import type { PodMembership } from '@/utils/pod-history';
import { renderWithProviders } from '@/utils/test-utils';

jest.mock('@react-navigation/native', () => ({
  useNavigation: () => ({ navigate: jest.fn() }),
}));
jest.mock('@/hooks/usePodChallenges', () => ({
  usePodChallenges: () => ({ challenges: [] }),
}));
let mockFacts: { ticket: unknown; payment: unknown } = { ticket: null, payment: null };
jest.mock('@/hooks/useBookingFacts', () => ({ useBookingFacts: () => mockFacts }));

const NOW = new Date('2026-05-10T12:00:00.000Z');

const TICKET = {
  id: 'tk',
  seats: 1,
  venue_name: 'Green Hall',
  venue_address: '12 Park Road',
  qr_token_image: 'data:image/png;base64,UVI=',
};
const PAYMENT = {
  id: 'pay1',
  total: 400,
  coupon_discount: 50,
  coins_redeemed: 20,
  currency_symbol: '₹',
};
const DIRECTIONS =
  'https://www.google.com/maps/dir/?api=1&destination=Green%20Hall%2C%2012%20Park%20Road';

const pod = (date: string, over: Record<string, unknown> = {}) => ({
  id: 'pod1',
  pod_id: 'p1',
  club_slug: 'club',
  pod_title: 'Sunset Pod',
  pod_date_time: date,
  pod_amount: 500,
  pod_type: 'PAID',
  pod_images_and_videos: [] as { url: string; type: string }[],
  ...over,
});

const booking = (id: string, of: unknown, over: Record<string, unknown> = {}): PodMembership =>
  ({
    id,
    status: 'JOINED',
    seats: 1,
    payment_id: 'pay1',
    pod: of,
    ...over,
  }) as unknown as PodMembership;

const handlers = () => ({
  onPodDetails: jest.fn(),
  onBackout: jest.fn(),
  onRejoin: jest.fn(),
  onRefundStatus: jest.fn(),
  onInvoice: jest.fn(),
  onTicket: jest.fn(),
  onSupport: jest.fn(),
  onBackoutTerms: jest.fn(),
  onGeneralTerms: jest.fn(),
  onRate: jest.fn(),
  onPhotos: jest.fn(),
});

const details = (item: PodMembership) => {
  const h = handlers();
  renderWithProviders(
    <PodHistoryDetails
      item={item}
      backingOut={false}
      rejoining={false}
      invoiceBusy={false}
      ticketBusy={false}
      notice={null}
      deductionPct={10}
      {...h}
    />,
  );
  return h;
};

let openURL: jest.SpyInstance;

beforeEach(() => {
  jest.useFakeTimers({ now: NOW });
  mockFacts = { ticket: null, payment: null };
  openURL = jest.spyOn(Linking, 'openURL').mockResolvedValue(undefined as never);
});

afterEach(() => {
  openURL.mockRestore();
  jest.useRealTimers();
});

describe('a booking still to come', () => {
  const coming = (over: Record<string, unknown> = {}) =>
    booking('m1', pod('2026-05-20T12:00:00.000Z', { locality: 'Gomti Nagar' }), over);

  it('shows what was paid, where to go with a map, and the code for the door', () => {
    mockFacts = { ticket: TICKET, payment: PAYMENT };
    details(coming({ seats: 2 }));
    expect(screen.getByTestId('ph-summary-date')).toHaveTextContent(/20 May/);
    expect(screen.getByTestId('ph-summary-price')).toHaveTextContent(/Paid.*400/);
    expect(screen.getByTestId('ph-venue')).toHaveTextContent(/Green Hall, Gomti Nagar/);
    expect(screen.getByTestId('ph-ticket-stub')).toHaveTextContent(/Ticket for 2 seats/);
    expect(screen.getByLabelText('Show this at the venue').props.source).toEqual({
      uri: TICKET.qr_token_image,
    });
    fireEvent.press(screen.getByTestId('ph-map'));
    expect(openURL).toHaveBeenCalledWith(DIRECTIONS);
    expect(screen.queryByTestId('ph-payment')).toBeNull();
    expect(screen.queryByTestId('ph-rate')).toBeNull();
  });

  it('reads a booking with no seat count as one seat on the ticket', () => {
    mockFacts = { ticket: TICKET, payment: PAYMENT };
    details(coming({ seats: null }));
    expect(screen.getByTestId('ph-ticket-stub')).toHaveTextContent(/Ticket for 1 seat/);
  });

  it('lets the facts take the room their words need, so a price stays on one line', () => {
    mockFacts = { ticket: TICKET, payment: PAYMENT };
    details(coming());
    const price = screen.getByTestId('ph-summary-price');
    // Grown from its own width, never squeezed to an equal share of the row.
    expect(price).toHaveStyle({ flexGrow: 0.8 });
    expect(StyleSheet.flatten(price.props.style).flexBasis).toBeUndefined();
  });

  it('admits one on a one-seat ticket and draws no map without a venue', () => {
    mockFacts = { ticket: { ...TICKET, venue_name: null, venue_address: null }, payment: null };
    details(coming());
    expect(screen.getByTestId('ph-ticket-stub')).toHaveTextContent(/Ticket for 1 seat/);
    expect(screen.getByTestId('ph-summary-price')).toHaveTextContent(/Price/);
    expect(screen.queryByTestId('ph-map')).toBeNull();
  });

  it('shows no door code for a booking that was backed out of', () => {
    mockFacts = { ticket: TICKET, payment: null };
    details(coming({ status: 'BACKED_OUT' }));
    expect(screen.queryByTestId('ph-ticket-stub')).toBeNull();
  });
});

describe('a pod the member went to', () => {
  const gone = (over: Record<string, unknown> = {}, podOver: Record<string, unknown> = {}) =>
    booking('m1', pod('2026-04-09T12:00:00.000Z', { zone_name: 'North', ...podOver }), over);

  it('can be rated, shows its photos and breaks the payment down', () => {
    mockFacts = { ticket: TICKET, payment: PAYMENT };
    const h = details(gone({ seats: 2 }));
    expect(screen.getByTestId('ph-summary-date')).toHaveTextContent(
      /9 Apr.*Green Hall, North · 2 seats$/,
    );
    const card = screen.getByTestId('ph-payment');
    expect(card).toHaveTextContent(/Discount.*50/);
    expect(card).toHaveTextContent(/Coins used20/);
    expect(card).toHaveTextContent(/Paid.*400/);
    fireEvent.press(screen.getByTestId('ph-rate-5'));
    expect(screen.getByTestId('ph-rate-5').props['aria-label']).toBe('Rate 5 out of 5');
    expect(h.onRate).toHaveBeenCalledTimes(1);
    fireEvent.press(screen.getByTestId('ph-photos'));
    expect(h.onPhotos).toHaveBeenCalledTimes(1);
    expect(screen.getAllByTestId('ph-backout-terms')).toHaveLength(1);
    expect(screen.queryByTestId('ph-ticket-stub')).toBeNull();
  });

  it('leaves out the discount and coins lines when neither was used', () => {
    mockFacts = { ticket: null, payment: { ...PAYMENT, coupon_discount: 0, coins_redeemed: 0 } };
    details(gone());
    const card = screen.getByTestId('ph-payment');
    expect(card).not.toHaveTextContent(/Discount/);
    expect(card).not.toHaveTextContent(/Coins used/);
  });

  it('says the price in the line when no payment was recorded', () => {
    details(gone({ payment_id: null }));
    expect(screen.getByTestId('ph-summary-date')).toHaveTextContent(/Paid pod ₹500/);
    expect(screen.queryByTestId('ph-payment')).toBeNull();
  });

  it('has neither rating nor photos once the pod was removed', () => {
    details(gone({}, { is_deleted: true }));
    expect(screen.queryByTestId('ph-rate')).toBeNull();
    expect(screen.queryByTestId('ph-photos')).toBeNull();
  });

  it('says the date is not available on a past line that has none', () => {
    renderWithProviders(
      <BookingFacts
        item={booking('m1', null)}
        ticket={null}
        payment={null}
        priceCaption="Free pod"
        past
      />,
    );
    expect(screen.getByTestId('ph-summary-date')).toHaveTextContent(
      'Date not available · Free pod',
    );
  });
});

describe('the sections of Pod History', () => {
  const items = [
    booking('m1', pod('2026-05-11T12:00:00.000Z', { locality: 'Gomti Nagar' })),
    booking('m2', pod('2026-05-20T12:00:00.000Z'), { seats: 3 }),
    booking(
      'm3',
      pod('2026-04-09T12:00:00.000Z', {
        pod_images_and_videos: [{ url: 'https://img/clay.jpg', type: 'IMAGE' }],
      }),
    ),
    booking('m4', pod('2026-03-02T12:00:00.000Z'), {
      status: 'BACKED_OUT',
      participation: {
        joined_at: '2026-01-01T10:00:00.000Z',
        backouts: [{ status: 'SPOT_FILLED', refund_status: 'PROCESSED', events: [] }],
      },
    }),
    booking('m5', null),
  ];

  it('leads with the next pod, then the later ones, then the past month by month', () => {
    const onOpen = jest.fn();
    renderWithProviders(<PodHistorySections items={items} onOpen={onOpen} />);
    for (const heading of ['Next up', 'Upcoming', 'April 2026', 'March 2026']) {
      expect(screen.getByText(heading)).toBeOnTheScreen();
    }
    expect(screen.getByTestId('pod-history-card-m2').props['aria-label']).toMatch(
      /^Sunset Pod, 20 May · .+ · 3 seats, Joined$/,
    );
    expect(screen.getByTestId('pod-history-card-m4').props['aria-label']).toMatch(
      /, Backed out · Refund initiated$/,
    );
    expect(screen.getByTestId('pod-history-card-m5').props['aria-label']).toBe('Pod, Joined');

    fireEvent.press(screen.getByTestId('pod-history-card-m1'));
    fireEvent.press(screen.getByTestId('pod-history-view-ticket'));
    fireEvent.press(screen.getByTestId('pod-history-card-m3'));
    expect(onOpen.mock.calls).toEqual([['m1'], ['m1'], ['m3']]);
  });

  it('lists a backed-out booking whose pod is gone without a month heading', () => {
    renderWithProviders(
      <PodHistorySections
        items={[booking('m6', null, { status: 'BACKED_OUT' })]}
        onOpen={jest.fn()}
      />,
    );
    expect(screen.getByTestId('pod-history-card-m6')).toBeOnTheScreen();
    expect(screen.queryByRole('heading')).toBeNull();
  });

  it('draws the next pod with its day, venue and directions', () => {
    mockFacts = { ticket: TICKET, payment: null };
    renderWithProviders(
      <PodHistoryNextCard item={items[0] as (typeof items)[number]} onPress={jest.fn()} />,
    );
    const next = screen.getByTestId('pod-history-next');
    expect(next).toHaveTextContent(/Tomorrow/);
    expect(next).toHaveTextContent(/Green Hall/);
    fireEvent.press(screen.getByTestId('pod-history-directions'));
    expect(openURL).toHaveBeenCalledWith(DIRECTIONS);
  });

  it.each([
    ['2026-05-10T14:00:00.000Z', /Today/],
    ['2026-05-15T12:00:00.000Z', /In 5 days/],
  ])('counts down a pod at %s', (date, words) => {
    renderWithProviders(
      <PodHistoryNextCard
        item={booking('m9', pod(date, { locality: 'Aliganj' }))}
        onPress={jest.fn()}
      />,
    );
    expect(screen.getByTestId('pod-history-next')).toHaveTextContent(words);
    expect(screen.getByTestId('pod-history-next')).toHaveTextContent(/Aliganj/);
    expect(screen.queryByTestId('pod-history-directions')).toBeNull();
  });

  it('still opens a booking with no pod on the record, with the generic title', () => {
    const onPress = jest.fn();
    renderWithProviders(<PodHistoryNextCard item={booking('m5', null)} onPress={onPress} />);
    expect(screen.getByTestId('pod-history-card-m5').props['aria-label']).toBe('Pod');
    fireEvent.press(screen.getByTestId('pod-history-view-ticket'));
    expect(onPress).toHaveBeenCalledTimes(1);
  });
});
