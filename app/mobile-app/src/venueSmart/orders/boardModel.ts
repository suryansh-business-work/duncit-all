import {
  VenueFoodStation,
  VenueKotStatus,
  VenuePosOrderType,
  type VenueSmartOrdersBoardQuery,
} from '@/generated/graphql/graphql';
import { errorCode } from '@/utils/errors';

/** One card on the board: a guest's QR food order or a counter kitchen ticket. */
export type BoardCard = VenueSmartOrdersBoardQuery['venueOrdersBoard']['cards'][number];

/** The board's three lists: to make, ready to serve, served today. */
export type BoardTab = 'active' | 'ready' | 'served';
export const BOARD_TABS: readonly BoardTab[] = ['active', 'ready', 'served'];

const TAB_OF: Readonly<Record<VenueKotStatus, BoardTab>> = {
  [VenueKotStatus.New]: 'active',
  [VenueKotStatus.Preparing]: 'active',
  [VenueKotStatus.Ready]: 'ready',
  [VenueKotStatus.Served]: 'served',
};

/** A ticket only moves forward, one step at a time (venueKot.service.ts). */
const NEXT: Readonly<Record<VenueKotStatus, VenueKotStatus | null>> = {
  [VenueKotStatus.New]: VenueKotStatus.Preparing,
  [VenueKotStatus.Preparing]: VenueKotStatus.Ready,
  [VenueKotStatus.Ready]: VenueKotStatus.Served,
  [VenueKotStatus.Served]: null,
};

/** The one step this board may move the card to; null for a QR order or a served ticket. */
export const nextStep = (card: BoardCard): VenueKotStatus | null =>
  card.movable ? NEXT[card.status] : null;

/** A QR order still in the kitchen's hands: it moves on the food orders screen, not here. */
export const movesElsewhere = (card: BoardCard): boolean =>
  !card.movable && NEXT[card.status] !== null;

export const inTab = (cards: readonly BoardCard[], tab: BoardTab): readonly BoardCard[] =>
  cards.filter((card) => TAB_OF[card.status] === tab);

/** The stations the board's tickets carry, in the server's order. */
export const stationsOn = (cards: readonly BoardCard[]): readonly VenueFoodStation[] =>
  Object.values(VenueFoodStation).filter((station) =>
    cards.some((card) => card.station === station),
  );

/**
 * One station's cards. A QR order names no station, so it shows under every
 * one: nobody misses a guest's order.
 */
export const forStation = (
  cards: readonly BoardCard[],
  station: VenueFoodStation | null,
): readonly BoardCard[] =>
  station ? cards.filter((card) => card.station === station || card.station === null) : cards;

const ORDER_TYPE_KEY: Readonly<Record<VenuePosOrderType, string>> = {
  [VenuePosOrderType.DineIn]: 'venueSmartOrders.place.DINE_IN',
  [VenuePosOrderType.Takeaway]: 'venueSmartOrders.place.TAKEAWAY',
  [VenuePosOrderType.Delivery]: 'venueSmartOrders.place.DELIVERY',
};

/** Where the order goes, as a copy key — used when the card has no table. */
export const placeKey = (card: BoardCard): string =>
  card.order_type ? ORDER_TYPE_KEY[card.order_type] : 'venueSmartOrders.place.qr';

/** Where the order goes: its table, else its order type (Takeaway) or "QR order". */
export const placeOf = (card: BoardCard, t: (key: string) => string): string =>
  card.table_label ?? t(placeKey(card));

/** The order in a few words for a message or a screen reader, e.g. "Table 05 · KOT 061". */
export const ticketName = (card: BoardCard, t: (key: string) => string): string =>
  `${placeOf(card, t)} · ${card.title}`;

export const statusKey = (status: VenueKotStatus) => `venueSmartOrders.status.${status}`;
export const stationKey = (station: VenueFoodStation) => `venueSmartOrders.station.${station}`;
export const moveKey = (status: VenueKotStatus) => `venueSmartOrders.move.${status}`;

export const STATUS_TONE: Readonly<Record<VenueKotStatus, string>> = {
  [VenueKotStatus.New]: '$info',
  [VenueKotStatus.Preparing]: '$warning',
  [VenueKotStatus.Ready]: '$success',
  [VenueKotStatus.Served]: '$muted',
};

/** The server's answer for a switched-off Kitchen orders feature. */
export const isFeatureOff = (error: unknown) => errorCode(error) === 'FEATURE_DISABLED';

/** The server's answer when someone else already moved the ticket past that step. */
export const isConflict = (error: unknown) => errorCode(error) === 'POS_CONFLICT';
