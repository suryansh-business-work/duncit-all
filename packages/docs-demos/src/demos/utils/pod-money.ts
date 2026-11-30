import {
  HOST_FREE_SPOT_NOTE,
  formatMoney,
  maxRedeemableCoins,
  payableSpots,
  clampSpots,
  spotsBounds,
  roundUpBill,
  settleBill,
  payingSeats,
  podSeatsTaken,
  MWEB_POD_VIABILITY_KEYS,
  appliedCommissionOfferNote,
  describeCommissionOffer,
  formatStatementMoney,
  offerBookingArgs,
  paidPodSubmitBlocked,
  podViabilityNotice,
  placeChargesTicketDraft,
  placeChargesTotal,
  type MyCommissionOffer,
  type PodPlaceCharge,
} from '@duncit/utils';
import { defineDemo, type PackageDemo } from '../../types';
import type { SpotsMock, SpotsRangeMock, SeatsSoldMock } from './mocks';
import { mwebT } from './translators';

export const podMoneyDemos: PackageDemo[] = [
  defineDemo<SpotsMock>({
    id: 'host-free-spot',
    title: 'The host sits in the pod and never pays',
    note:
      'Change total_spots: every money figure on the platform bills one seat fewer, because the host occupies one of them.',
    mock: { total_spots: 8, price_per_spot: 450 },
    compute: (mock) => {
      const payable = payableSpots(mock.total_spots);
      return {
        'payableSpots(total_spots)': payable,
        'Seats billed': `${payable} of ${mock.total_spots}`,
        'Pod earns': formatMoney(payable * mock.price_per_spot),
        'If the host were billed too': formatMoney(mock.total_spots * mock.price_per_spot),
        'The rule, in words': HOST_FREE_SPOT_NOTE,
      };
    },
  }),

  defineDemo<SpotsRangeMock>({
    id: 'spots-venue-range',
    title: 'Spots are the venue booking’s guests',
    note:
      'Create Pod shows ONE number. It may be anything from the higher floor (activity minimum, venue minimum guests) up to the lower cap (space capacity, venue maximum guests) — not only the cap. Set venue_max_guests to 0 for no venue limit.',
    mock: { activity_min: 4, space_capacity: 50, venue_min_guests: 2, venue_max_guests: 20, typed_spots: 35 },
    compute: (mock) => {
      const bounds = spotsBounds({
        minPax: mock.activity_min,
        venueCapacity: mock.space_capacity,
        venueMinPax: mock.venue_min_guests,
        venueMaxPax: mock.venue_max_guests,
      });
      return {
        'spotsBounds(...)': `${bounds.min} – ${bounds.max}${bounds.slidable ? ' (slider)' : ' (fixed)'}`,
        'clampSpots(typed_spots, bounds)': clampSpots(mock.typed_spots, bounds),
        'Booking guests sent with the pod': clampSpots(mock.typed_spots, bounds),
      };
    },
  }),

  defineDemo<SeatsSoldMock>({
    id: 'seats-not-people',
    title: 'Ten seats sold to three people',
    note:
      'seats_taken is the server’s attendees + extra_seats. Set it to 3 — the length of pod_attendees, which is what every table used to count — and watch both the occupancy and the revenue collapse to a third of the truth: one buyer who took seven seats appears in that list exactly once.',
    mock: {
      pod_attendees: ['host-1', 'u-prakhar', 'u-sangini'],
      pod_hosts_id: ['host-1'],
      seats_taken: 10,
      price_per_seat: 500,
    },
    compute: (mock) => ({
      'podSeatsTaken(pod)': podSeatsTaken(mock),
      'Bookings (pod_attendees.length)': mock.pod_attendees.length,
      'payingSeats(pod, hosts)': payingSeats(mock, mock.pod_hosts_id),
      'Pod collected': formatMoney(payingSeats(mock, mock.pod_hosts_id) * mock.price_per_seat),
      'If bookings were billed instead': formatMoney(
        (mock.pod_attendees.length - mock.pod_hosts_id.length) * mock.price_per_seat,
      ),
    }),
  }),

  defineDemo<{
    is_free: boolean;
    fresh: boolean;
    viable: boolean;
    viability_reason: string | null;
    minimum_viable_ticket_price: number | null;
    venue_min_business: number;
    offer: { model: string; start_at: string; end_at: string };
  }>({
    id: 'paid-pod-viability',
    title: 'Create Pod waits for the server’s verdict',
    note:
      'The server judges a paid pod with every spot filled: ticket money minus Duncit’s venue commission must be MORE than the venue’s minimum business, it must cover the venue, and the host must earn more than ₹0. Set fresh to false (the price is still debouncing, or the request failed) and Create Pod stays off even with viable true. Flip is_free and nothing is judged. Change viability_reason or clear minimum_viable_ticket_price and the copy changes with it. The offer’s model and window are what the projection is asked with.',
    mock: {
      is_free: false,
      fresh: true,
      viable: false,
      viability_reason: 'BELOW_MIN_BUSINESS',
      minimum_viable_ticket_price: 124,
      venue_min_business: 1000,
      offer: { model: 'PER_HOUR', start_at: '2030-06-01T18:00:00Z', end_at: '2030-06-01T19:20:00Z' },
    },
    compute: (mock) => {
      const notice = podViabilityNotice(mock, MWEB_POD_VIABILITY_KEYS, mwebT, (rupees) => formatStatementMoney(rupees, '₹'));
      return {
        'paidPodSubmitBlocked(is_free, fresh, verdict)': paidPodSubmitBlocked(mock.is_free, mock.fresh, mock),
        'Notice title': notice?.title ?? 'none — the pod is viable',
        'Notice body': notice?.body ?? 'none',
        'offerBookingArgs(offer)': offerBookingArgs(mock.offer),
      };
    },
  }),

  defineDemo<{ bill_after_coupon: number; coin_balance: number; coins_applied: number }>({
    id: 'round-off',
    title: 'Every bill is rounded up to the whole rupee',
    note:
      'Change bill_after_coupon to an amount ending in paise: the bill is rounded UP before coins are taken, so whole coins can clear all of it and whatever is charged is a whole number. The round-off is its own row and is never taxed.',
    mock: { bill_after_coupon: 101.47, coin_balance: 500, coins_applied: 60 },
    compute: (mock) => {
      const bill = settleBill(mock.bill_after_coupon, mock.coins_applied);
      return {
        'roundUpBill(bill_after_coupon)': roundUpBill(mock.bill_after_coupon),
        'maxRedeemableCoins(coin_balance, bill_after_coupon)': maxRedeemableCoins(
          mock.coin_balance,
          mock.bill_after_coupon,
        ),
        'settleBill(bill_after_coupon, coins_applied)': bill,
        'Taxed on (GST extracted from this)': formatMoney(bill.taxable, { decimals: 2 }),
        'Round off row': bill.roundOff > 0 ? `+ ${formatMoney(bill.roundOff, { decimals: 2 })}` : 'hidden',
        'Total payable': formatMoney(bill.payable, { decimals: 2 }),
      };
    },
  }),

  defineDemo<MyCommissionOffer & { commission_saving: number }>({
    id: 'commission-offer',
    title: 'A commission offer, in the words both apps print',
    note:
      'Set discount_pct below 100, take charges out of components, or make it a VENUE offer: the banner on Create a Pod and the studios says it, and the earnings panel says what the host gains.',
    mock: {
      id: 'demo',
      kind: 'HOST',
      venue_id: null,
      venue_name: 'Sector 62 Arena',
      name: 'Diwali zero commission',
      description: 'Our thank-you for hosting with us.',
      discount_pct: 100,
      components: ['PLATFORM_FEE', 'HOST_COMMISSION', 'VENUE_COMMISSION', 'CLUB_ADMIN'],
      pods_limit: 5,
      pods_left: 4,
      starts_at: '2026-12-01T00:00:00.000Z',
      ends_at: '2026-12-31T00:00:00.000Z',
      state: 'RUNNING',
      commission_saving: 512.5,
    },
    compute: (mock) => {
      const copy = describeCommissionOffer(mock, mwebT, (iso) => iso.slice(0, 10));
      const projection = { commission_offers: [{ name: mock.name }], commission_saving: mock.commission_saving };
      return {
        'Banner title': copy.title,
        'What it gives': copy.benefit,
        'Pods left': copy.remaining,
        When: copy.when,
        'Earnings panel': appliedCommissionOfferNote(projection, mwebT, (value) => formatStatementMoney(value, '₹')) ?? 'hidden',
      };
    },
  }),

  defineDemo<{ pod_title: string; charges: PodPlaceCharge[] }>({
    id: 'place-charges',
    title: 'Place charges are paid at the venue, never to Duncit',
    note:
      'Edit the charges: this is what the confirmation before Join / Book totals, and the ticket one tap on "Report to support" opens. Clear the list and no confirmation is shown at all.',
    mock: {
      pod_title: 'Sunday Board Games',
      charges: [
        { label: 'Entry', amount: 200, note: 'Includes one drink' },
        { label: 'Table', amount: 300 },
      ],
    },
    compute: (mock) => {
      const draft = placeChargesTicketDraft({
        podId: 'pod-demo',
        podTitle: mock.pod_title,
        currencySymbol: '₹',
        charges: mock.charges,
      });
      return {
        'Asks before joining': mock.charges.length > 0 ? 'yes' : 'no — nothing to accept',
        'placeChargesTotal(charges)': formatMoney(placeChargesTotal(mock.charges)),
        'Ticket subject': draft.subject,
        'Ticket body': draft.body_text,
      };
    },
  }),
];
