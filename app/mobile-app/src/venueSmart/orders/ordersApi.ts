import { graphqlRequest } from '@/services/graphql.client';
import type { VenueKotStatus } from '@/generated/graphql/graphql';

import type { BoardCard } from './boardModel';
import { SetVenueSmartKotStatusDocument, VenueSmartOrdersBoardDocument } from './queries';

/** Every call the Orders board makes to the server. */
export interface OrdersApi {
  /** The venue's board: QR food orders and kitchen tickets, oldest first. */
  loadBoard: (venueId: string) => Promise<readonly BoardCard[]>;
  /** Move one kitchen ticket to its next step (the server refuses a step back). */
  moveTicket: (kotId: string, status: VenueKotStatus) => Promise<void>;
}

/**
 * The owner signed in on this phone: no deviceSession, the owner's own token.
 * A paired kitchen tablet will answer its stored session here instead — the
 * one place that changes when device mode comes.
 */
const deviceSession = (): string | undefined => undefined;

const ownerApi: OrdersApi = {
  loadBoard: async (venueId) => {
    const data = await graphqlRequest(
      VenueSmartOrdersBoardDocument,
      { venue_id: venueId, deviceSession: deviceSession() },
      { auth: true },
    );
    return data.venueOrdersBoard.cards;
  },
  moveTicket: async (kotId, status) => {
    await graphqlRequest(
      SetVenueSmartKotStatusDocument,
      { kot_id: kotId, status, deviceSession: deviceSession() },
      { auth: true },
    );
  },
};

/** The Orders board's GraphQL calls, all of them, in one hook. */
export function useOrdersApi(): OrdersApi {
  return ownerApi;
}
