/**
 * What the staff order screen suites share: the venue, the screen link's two
 * answers (which venue and role, and its board), an order, and mounting the
 * /kitchen route with a session already on the device or not.
 */
import type { MockedResponse } from '@apollo/client/testing';
import { venueKitchenSessionKey, type VenueKitchenRole } from '@duncit/utils';
import KitchenScreenPage from '../pages/kitchen-screen-page/KitchenScreenPage';
import { VENUE_KITCHEN_BOARD, VENUE_KITCHEN_SCREEN } from '../pages/kitchen-screen-page/kitchen.documents';
import { renderWithProviders } from './render';

export const VENUE = '64b7f0c2a1e4c9d3f0a1b2c3';
export const NOW = new Date().toISOString();

export const screenAnswer = (role: VenueKitchenRole, found: { ready: boolean } | null): MockedResponse => ({
  request: { query: VENUE_KITCHEN_SCREEN, variables: { venue_id: VENUE, role } },
  result: {
    data: {
      venueKitchenScreen: found && {
        __typename: 'VenueKitchenScreen',
        venue_id: VENUE,
        venue_name: 'Cafe Uno',
        role,
        ready: found.ready,
      },
    },
  },
  maxUsageCount: Number.POSITIVE_INFINITY,
});

export const order = (over: Record<string, unknown> = {}) => ({
  __typename: 'VenueKitchenOrder',
  id: 'o1',
  order_no: 'FOOD-1',
  status: 'PLACED',
  table_label: 'T4',
  note: 'No onion',
  customer_name: 'Asha',
  customer_phone: null,
  items: [{ __typename: 'VenueKitchenOrderLine', name: 'Paneer Tikka', diet: 'VEG', quantity: 2, line_total: null }],
  total: null,
  currency_symbol: '₹',
  paid_at: NOW,
  created_at: NOW,
  ...over,
});

/** The steps the server lets each role's screen take (venueKitchen.constants.ts), as the board sends them. */
const MOVES_TO: Readonly<Record<VenueKitchenRole, string[]>> = {
  OWNER: ['ACCEPTED', 'PREPARING', 'READY', 'SERVED'],
  MANAGER: ['ACCEPTED', 'PREPARING', 'READY', 'SERVED'],
  CHEF: ['ACCEPTED', 'PREPARING', 'READY'],
  KITCHEN: [],
};

export const boardAnswer = (session: string, role: VenueKitchenRole, over: Record<string, unknown> = {}): MockedResponse => ({
  request: { query: VENUE_KITCHEN_BOARD, variables: { session } },
  result: {
    data: {
      venueKitchenBoard: {
        __typename: 'VenueKitchenBoard',
        venue_name: 'Cafe Uno',
        role,
        server_time: NOW,
        orders: [order()],
        moves_to: MOVES_TO[role],
        today: null,
        ...over,
      },
    },
  },
  maxUsageCount: Number.POSITIVE_INFINITY,
});

/** A screen that signed in earlier on this device. */
export const signedInAs = (role: VenueKitchenRole, session: string) =>
  localStorage.setItem(venueKitchenSessionKey(VENUE, role), session);

export const storedSession = (role: VenueKitchenRole) => localStorage.getItem(venueKitchenSessionKey(VENUE, role));

/** The screen link for `role` (lower case, as the owner copies it). */
export const openScreen = (role: string, mocks: MockedResponse[]) =>
  renderWithProviders(<KitchenScreenPage />, { route: `/kitchen/${VENUE}/${role}`, path: '/kitchen/:venueId/:role', mocks });
