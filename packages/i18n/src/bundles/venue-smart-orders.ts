import type { NestedCatalogue } from '../catalogue';

/** Venue Smart's Orders tab inside Venue Studio: the kitchen board and its tickets. */
export const VENUE_SMART_ORDERS_BUNDLE: NestedCatalogue = {
  venueSmartOrders: {
    heading: 'Orders',
    loading: 'Loading orders',
    retry: 'Try again',
    noVenue: 'Add a venue first to see its orders.',
    loadFailed: 'Your orders did not load.',
    stale: 'The board could not refresh. These may be out of date.',
    tabs: {
      label: 'Order lists',
      active: 'Active',
      ready: 'Ready',
      served: 'Served',
      count: '{name}, {count} orders',
    },
    stations: {
      label: 'Stations',
      all: 'All',
    },
    station: {
      KITCHEN: 'Kitchen',
      BAR: 'Bar',
    },
    status: {
      NEW: 'New',
      PREPARING: 'Preparing',
      READY: 'Ready',
      SERVED: 'Served',
    },
    place: {
      DINE_IN: 'Dine in',
      TAKEAWAY: 'Takeaway',
      DELIVERY: 'Delivery',
      qr: 'QR order',
    },
    card: {
      qty: '{qty}×',
      note: 'Note: {note}',
      waiting: 'Waiting {time}',
      placedAt: 'Came in at {time}',
      qrNote: 'Guest QR order. Move it on the food orders screen.',
    },
    move: {
      PREPARING: 'Start preparing',
      READY: 'Mark ready',
      SERVED: 'Mark served',
      label: '{action}, {ticket}',
      conflict: '{ticket} was already moved by someone else. The board is up to date now.',
      failed: '{ticket} did not move. Try again.',
    },
    empty: {
      active: 'No orders to make',
      ready: 'Nothing waiting to be served',
      served: 'Nothing served yet today',
      hint: 'New orders show up here by themselves.',
    },
  },
};
