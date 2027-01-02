import { requireAuth } from '@middleware/rbac';
import type { GraphQLContext } from '@context';
import { myLiveRoles } from './liveRoles.service';

/**
 * No `requireRole`: hosting, owning the venue, administering the club and
 * holding a ticket are relationships on the pod, which the service reads from
 * the signed-in user's id alone. There is no argument to point elsewhere.
 */
export const liveRolesResolvers = {
  Query: {
    myLiveRoles: (_p: unknown, _a: unknown, ctx: GraphQLContext) => myLiveRoles(requireAuth(ctx).id),
  },
};
