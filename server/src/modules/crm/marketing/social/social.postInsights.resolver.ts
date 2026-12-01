import type { GraphQLContext } from '@context';
import { requireRole } from '@middleware/rbac';
import { socialPostInsights, type PostInsightsArgs } from './social.postInsights';
import { PUBLISH_ROLES } from './social.publish.roles';

/** Whoever may open a post on the calendar may see how it did. */
const READ_ROLES = [...PUBLISH_ROLES, 'MARKETING_EDITOR'];

export const socialPostInsightsResolvers = {
  Query: {
    socialPostInsights: (_p: unknown, args: PostInsightsArgs, ctx: GraphQLContext) => {
      requireRole(ctx, READ_ROLES);
      return socialPostInsights(args);
    },
  },
};
