import { gql, type TypedDocumentNode } from '@apollo/client';
import {
  MOVE_VENUE_KITCHEN_ORDER_MUTATION,
  SIGN_IN_VENUE_KITCHEN_MUTATION,
  VENUE_KITCHEN_BOARD_QUERY,
  VENUE_KITCHEN_SCREEN_QUERY,
  type VenueFoodOrderStatus,
  type VenueKitchenBoard,
  type VenueKitchenOrder,
  type VenueKitchenRole,
  type VenueKitchenScreen,
  type VenueKitchenSession,
} from '@duncit/utils';

/**
 * The staff screen's four operations, parsed once. The text is @duncit/utils' —
 * the same contract the owner's Order screens card hands links out for.
 */

export const VENUE_KITCHEN_SCREEN: TypedDocumentNode<
  { venueKitchenScreen: VenueKitchenScreen | null },
  { venue_id: string; role: VenueKitchenRole }
> = gql(VENUE_KITCHEN_SCREEN_QUERY);

export const SIGN_IN_VENUE_KITCHEN: TypedDocumentNode<
  { signInVenueKitchen: VenueKitchenSession },
  { input: { venue_id: string; role: VenueKitchenRole; email: string; password: string } }
> = gql(SIGN_IN_VENUE_KITCHEN_MUTATION);

export const VENUE_KITCHEN_BOARD: TypedDocumentNode<{ venueKitchenBoard: VenueKitchenBoard }, { session: string }> =
  gql(VENUE_KITCHEN_BOARD_QUERY);

export const MOVE_VENUE_KITCHEN_ORDER: TypedDocumentNode<
  { moveVenueKitchenOrder: VenueKitchenOrder },
  { session: string; order_id: string; status: VenueFoodOrderStatus }
> = gql(MOVE_VENUE_KITCHEN_ORDER_MUTATION);
