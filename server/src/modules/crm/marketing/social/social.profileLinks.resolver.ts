import type { GraphQLContext } from '@context';
import { hasRole, requireRole } from '@middleware/rbac';
import { PUBLISH_ROLES } from './social.publish.roles';
import { loadBrandSocialLinkSettings, publicBrandSocialLinks, saveBrandSocialLinks } from './social.profileLinks';

/** Who sees the rows: the marketing team, an editor included. */
const READ_ROLES = [...PUBLISH_ROLES, 'MARKETING_EDITOR'];

/** Who changes them: they are on every website and app at once, so not a city's admin or an editor. */
const EDIT_ROLES = ['SUPER_ADMIN', 'MARKETING_MANAGER'];

export const socialProfileLinksResolvers = {
  Query: {
    // Public: the websites are built and browsed signed out, and the links are
    // the same for everybody (also why it is response-cached).
    brandSocialLinks: () => publicBrandSocialLinks(),
    brandSocialLinkSettings: async (_p: unknown, _a: unknown, ctx: GraphQLContext) => {
      const user = requireRole(ctx, READ_ROLES);
      return { ...(await loadBrandSocialLinkSettings()), can_edit: hasRole(user, EDIT_ROLES) };
    },
  },
  Mutation: {
    saveBrandSocialLinks: async (_p: unknown, args: { links: unknown }, ctx: GraphQLContext) => {
      const user = requireRole(ctx, EDIT_ROLES);
      return { ...(await saveBrandSocialLinks(args.links, user.id)), can_edit: true };
    },
  },
};
