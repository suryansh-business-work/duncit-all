import type { GraphQLContext } from '@context';
import { hasRole, requireAuth } from '@middleware/rbac';
import { consoleEditors } from '@modules/portals/console-access';
import { venueKitchenBoardService } from './venueKitchen.board';
import { venueKitchenService, type KitchenSignInInput, type SetKitchenLoginInput } from './venueKitchen.service';

/**
 * Managing a venue's screen logins needs a session that owns the venue (or a
 * Venues console editor, the same people who may run its board). The screen's
 * own calls carry no Duncit session at all: signing in takes the role's e-mail
 * and password, and the board takes the screen session that sign-in returned.
 */
const VENUE_EDIT = consoleEditors('VENUE');

function operator(ctx: GraphQLContext) {
  const user = requireAuth(ctx);
  return { userId: user.id, isAdmin: hasRole(user, VENUE_EDIT) };
}

export const venueKitchenResolvers = {
  Query: {
    venueKitchenLogins: (_p: unknown, args: { venue_id: string }, ctx: GraphQLContext) => {
      const { userId, isAdmin } = operator(ctx);
      return venueKitchenService.logins(userId, isAdmin, args.venue_id);
    },
    venueKitchenScreen: (_p: unknown, args: { venue_id: string; role: string }) =>
      venueKitchenService.screen(args.venue_id, args.role),
    venueKitchenBoard: (_p: unknown, args: { session: string }) => venueKitchenBoardService.board(args.session),
  },
  Mutation: {
    setVenueKitchenLogin: (_p: unknown, args: { input: SetKitchenLoginInput }, ctx: GraphQLContext) => {
      const { userId, isAdmin } = operator(ctx);
      return venueKitchenService.setLogin(userId, isAdmin, args.input);
    },
    removeVenueKitchenLogin: (_p: unknown, args: { venue_id: string; role: string }, ctx: GraphQLContext) => {
      const { userId, isAdmin } = operator(ctx);
      return venueKitchenService.removeLogin(userId, isAdmin, args.venue_id, args.role);
    },
    signInVenueKitchen: (_p: unknown, args: { input: KitchenSignInInput }) => venueKitchenService.signIn(args.input),
    moveVenueKitchenOrder: (_p: unknown, args: { session: string; order_id: string; status: string }) =>
      venueKitchenBoardService.move(args.session, args.order_id, args.status),
  },
};
