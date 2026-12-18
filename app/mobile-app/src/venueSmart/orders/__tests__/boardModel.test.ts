import {
  VenueFoodStation,
  VenueKotStatus,
  VenueOrdersBoardSource,
  VenuePosOrderType,
} from '@/generated/graphql/graphql';
import { ApiError } from '@/utils/errors';

import {
  forStation,
  inTab,
  isConflict,
  isFeatureOff,
  movesElsewhere,
  nextStep,
  placeKey,
  placeOf,
  ticketName,
  stationsOn,
  type BoardCard,
} from '../boardModel';

const card = (over: Partial<BoardCard> = {}): BoardCard => ({
  id: 'k1',
  source: VenueOrdersBoardSource.Pos,
  title: 'KOT 061',
  order_type: VenuePosOrderType.DineIn,
  table_label: 'Table 05',
  station: VenueFoodStation.Kitchen,
  status: VenueKotStatus.New,
  placed_at: '2026-12-17T09:00:00.000Z',
  age_seconds: 60,
  movable: true,
  note: null,
  lines: [],
  ...over,
});

const qr = (over: Partial<BoardCard> = {}) =>
  card({
    source: VenueOrdersBoardSource.Qr,
    station: null,
    order_type: null,
    movable: false,
    ...over,
  });

describe('nextStep', () => {
  it.each([
    [VenueKotStatus.New, VenueKotStatus.Preparing],
    [VenueKotStatus.Preparing, VenueKotStatus.Ready],
    [VenueKotStatus.Ready, VenueKotStatus.Served],
    [VenueKotStatus.Served, null],
  ])('moves a %s ticket only one step forward', (status, next) => {
    expect(nextStep(card({ status }))).toBe(next);
  });

  it('never offers a move for a QR order', () => {
    expect(nextStep(qr())).toBeNull();
  });
});

describe('movesElsewhere', () => {
  it('flags a QR order still in the kitchen', () => {
    expect(movesElsewhere(qr({ status: VenueKotStatus.Ready }))).toBe(true);
  });

  it('is false for a served QR order and for a counter ticket', () => {
    expect(movesElsewhere(qr({ status: VenueKotStatus.Served }))).toBe(false);
    expect(movesElsewhere(card())).toBe(false);
  });
});

describe('inTab', () => {
  const cards = [
    card({ id: 'a', status: VenueKotStatus.New }),
    card({ id: 'b', status: VenueKotStatus.Preparing }),
    card({ id: 'c', status: VenueKotStatus.Ready }),
    card({ id: 'd', status: VenueKotStatus.Served }),
  ];

  it('puts new and preparing orders under Active', () => {
    expect(inTab(cards, 'active').map((each) => each.id)).toEqual(['a', 'b']);
  });

  it('keeps Ready and Served apart', () => {
    expect(inTab(cards, 'ready').map((each) => each.id)).toEqual(['c']);
    expect(inTab(cards, 'served').map((each) => each.id)).toEqual(['d']);
  });
});

describe('stations', () => {
  const kitchen = card({ id: 'k' });
  const bar = card({ id: 'b', station: VenueFoodStation.Bar });
  const guest = qr({ id: 'q' });

  it('lists each station the tickets carry once, in the server order', () => {
    expect(stationsOn([kitchen, guest, kitchen, bar])).toEqual([
      VenueFoodStation.Bar,
      VenueFoodStation.Kitchen,
    ]);
    expect(stationsOn([guest])).toEqual([]);
  });

  it('keeps every card for all stations', () => {
    expect(forStation([kitchen, bar, guest], null)).toHaveLength(3);
  });

  it('keeps one station and the QR orders, which name none', () => {
    expect(forStation([kitchen, bar, guest], VenueFoodStation.Bar).map((each) => each.id)).toEqual([
      'b',
      'q',
    ]);
  });
});

describe('placeKey', () => {
  it.each([
    [VenuePosOrderType.DineIn, 'venueSmartOrders.place.DINE_IN'],
    [VenuePosOrderType.Takeaway, 'venueSmartOrders.place.TAKEAWAY'],
    [VenuePosOrderType.Delivery, 'venueSmartOrders.place.DELIVERY'],
  ])('names a %s order', (orderType, key) => {
    expect(placeKey(card({ order_type: orderType }))).toBe(key);
  });

  it('calls an order with no type a QR order', () => {
    expect(placeKey(qr())).toBe('venueSmartOrders.place.qr');
  });
});

describe('placeOf and ticketName', () => {
  const t = (key: string) => `text:${key}`;

  it('names the table when the order has one', () => {
    expect(placeOf(card(), t)).toBe('Table 05');
    expect(ticketName(card(), t)).toBe('Table 05 · KOT 061');
  });

  it('falls back to the order type copy without a table', () => {
    expect(ticketName(card({ table_label: null }), t)).toBe(
      'text:venueSmartOrders.place.DINE_IN · KOT 061',
    );
  });
});

describe('server answers', () => {
  it('reads FEATURE_DISABLED as switched off and nothing else', () => {
    expect(isFeatureOff(new ApiError('off', 200, { code: 'FEATURE_DISABLED' }))).toBe(true);
    expect(isFeatureOff(new Error('down'))).toBe(false);
  });

  it('reads POS_CONFLICT as moved by someone else', () => {
    expect(isConflict(new ApiError('moved', 200, { code: 'POS_CONFLICT' }))).toBe(true);
    expect(isConflict(new ApiError('nope', 200, { code: 'FORBIDDEN' }))).toBe(false);
  });
});
