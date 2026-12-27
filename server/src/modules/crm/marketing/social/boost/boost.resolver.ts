import type { GraphQLContext } from '@context';
import { requireRole } from '@middleware/rbac';
import type { TableQueryInput } from '@utils/table-query';
import { EDITOR_ROLES } from '../social.publish.roles';
import { socialBoostService } from './boost.service';

/** Who may spend the ad account's money. Narrower than who may publish a post. */
export const BOOST_SPEND_ROLES: readonly string[] = ['SUPER_ADMIN', 'MARKETING_MANAGER'];

type Ctx = GraphQLContext;
type IdArgs = { id: string };

export const socialBoostResolvers = {
  Query: {
    socialBoostSetup: (_p: unknown, _a: unknown, ctx: Ctx) => {
      requireRole(ctx, EDITOR_ROLES);
      return socialBoostService.setup();
    },
    socialBoostablePosts: (_p: unknown, _a: unknown, ctx: Ctx) => {
      requireRole(ctx, EDITOR_ROLES);
      return socialBoostService.posts();
    },
    socialBoostCities: (_p: unknown, args: { q: string }, ctx: Ctx) => {
      requireRole(ctx, EDITOR_ROLES);
      return socialBoostService.cities(args.q);
    },
    socialBoostsTable: (_p: unknown, args: { query?: TableQueryInput | null }, ctx: Ctx) => {
      requireRole(ctx, EDITOR_ROLES);
      return socialBoostService.table(args.query);
    },
    socialBoost: (_p: unknown, args: IdArgs & { refresh?: boolean | null }, ctx: Ctx) => {
      requireRole(ctx, EDITOR_ROLES);
      return socialBoostService.get(args.id, Boolean(args.refresh));
    },
  },
  Mutation: {
    createSocialBoost: (_p: unknown, args: { input: unknown }, ctx: Ctx) => {
      const user = requireRole(ctx, BOOST_SPEND_ROLES);
      return socialBoostService.create(args.input, user.id);
    },
    startSocialBoost: (_p: unknown, args: IdArgs, ctx: Ctx) => {
      const user = requireRole(ctx, BOOST_SPEND_ROLES);
      return socialBoostService.start(args.id, user.id);
    },
    // Stopping spend is safe, so anyone who works the posts may do it.
    pauseSocialBoost: (_p: unknown, args: IdArgs, ctx: Ctx) => {
      const user = requireRole(ctx, EDITOR_ROLES);
      return socialBoostService.pause(args.id, user.id);
    },
  },
};
