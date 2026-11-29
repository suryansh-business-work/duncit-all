import {
  bookingEndOptions,
  bookingStartOptions,
  formatStatementMoney,
  offerPickerRules,
  venueOfferInput,
  venueQuoteLines,
  type BookingCalendarDay,
  type VenueOfferModel,
  type VenueQuote,
} from '@duncit/utils';
import { defineDemo, type PackageDemo } from '../../types';

interface VenueOfferMock {
  /** How the host offers to pay the venue. */
  model: VenueOfferModel;
  /** The amount the host typed. */
  rate: string;
  /** Gap the venue keeps around every booking. */
  buffer_minutes: number;
  /** Earliest a booking may start from now. */
  min_notice_minutes: number;
  /** One day of venueOfferCalendar, opening 10:00–22:00 IST with 15:00–17:00 already booked. */
  day: BookingCalendarDay;
  /** The start the host tapped. */
  start: string;
  guests: number;
  /** The quote's frozen pricing switches: the venue's GST / Duncit's fee inside the quoted price (true) or on top. */
  gst_inclusive: boolean;
  commission_inclusive: boolean;
}

/**
 * venueOfferQuote's answer for the sample booking (2 h × ₹1,500 + a ₹600 weekend rule + ₹300 cleaning
 * = ₹3,900 quoted; GST 18%, Duncit 10% of the quoted price), for each pair of switches — the server's
 * numbers, never added up here.
 */
const SAMPLE_QUOTE: Omit<VenueQuote, 'taxes' | 'venue_payout' | 'total'> = {
  model: 'PER_HOUR',
  rate: 1500,
  pax: 20,
  hours: 2,
  base: 3000,
  rules: [{ type: 'WEEKDAY_SURCHARGE', label: 'Weekend', amount: 600 }],
  cleaning_fee: 300,
  pet_fee: 0,
  gst_pct: 18,
  platform_fee_pct: 10,
  platform_fee: 390,
  deposit: 2000,
};
const SERVER_MONEY: Record<string, Pick<VenueQuote, 'taxes' | 'venue_payout' | 'total'>> = {
  // Both inside (the default): the pod pays the quoted ₹3,900; the venue receives ₹3,510, GST ₹535.42 of it.
  'true/true': { taxes: 535.42, venue_payout: 3510, total: 3900 },
  // GST on top of the venue's ₹3,510 share.
  'false/true': { taxes: 631.8, venue_payout: 4141.8, total: 4531.8 },
  // The venue keeps ₹3,900 (GST ₹594.92 inside); Duncit's ₹390 on top.
  'true/false': { taxes: 594.92, venue_payout: 3900, total: 4290 },
  // Both on top (the old rule): ₹3,900 + GST ₹702 + Duncit ₹390.
  'false/false': { taxes: 702, venue_payout: 4602, total: 4992 },
};

const IST = 'Asia/Kolkata';

export const venueBookingDemos: PackageDemo[] = [
  defineDemo<VenueOfferMock>({
    id: 'venue-booking',
    title: 'venue-booking + venue-offer — what a host may pick, the offer it sends, and the price card',
    note:
      'Starts sit on the 30-minute grid counted from local midnight and skip the booked 15:00–17:00. Raise buffer_minutes to 60 and the starts next to it drop out too. Change start to 13:00 and the end list stops at 15:00. Clear rate (or set it to 0) and there is no offer to send. The price rows come from a sample venueOfferQuote — the app never adds them up itself. With both pricing switches on (the default) the GST and Duncit fee are listed as already in the total; set gst_inclusive or commission_inclusive to false and that part moves into the rows, on top.',
    mock: {
      model: 'PER_HOUR',
      rate: '1500',
      buffer_minutes: 0,
      min_notice_minutes: 0,
      day: {
        date: '2026-11-07',
        closed_reason: null,
        open: '2026-11-07T04:30:00.000Z',
        close: '2026-11-07T16:30:00.000Z',
        busy: [{ start: '2026-11-07T09:30:00.000Z', end: '2026-11-07T11:30:00.000Z' }],
        slots: [],
      },
      start: '2026-11-07T07:30:00.000Z',
      guests: 20,
      gst_inclusive: true,
      commission_inclusive: true,
    },
    compute: (mock) => {
      const money = (value: number) => formatStatementMoney(value, '₹');
      const rules = offerPickerRules(mock);
      const { lines, included, total, deposit } = venueQuoteLines(
        {
          ...SAMPLE_QUOTE,
          ...SERVER_MONEY[`${mock.gst_inclusive}/${mock.commission_inclusive}`],
          gst_inclusive: mock.gst_inclusive,
          commission_inclusive: mock.commission_inclusive,
        },
        money
      );
      const ends = bookingEndOptions(mock.day, rules, mock.start, IST);
      return {
        starts: bookingStartOptions(mock.day, rules, IST, Date.parse('2026-11-01T00:00:00Z')),
        ends,
        venue_offer: venueOfferInput({
          start: mock.start,
          end: ends[3] ?? null,
          pax: mock.guests,
          pets: false,
          spaceLabel: 'Lawn',
          model: mock.model,
          rate: mock.rate,
        }),
        priceCard: lines.map((line) => `${line.label ?? line.labelKey}: ${money(line.amount)}`),
        alreadyInTheTotal: included.map((line) => `${line.labelKey}: ${money(line.amount)}`),
        total: money(total),
        depositAtVenue: money(deposit),
      };
    },
  }),
];
