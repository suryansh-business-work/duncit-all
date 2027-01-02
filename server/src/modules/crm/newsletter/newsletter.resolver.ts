import type { GraphQLContext } from '@context';
import type { TableQueryInput } from '@utils/table-query';
import { requireRole } from '@middleware/rbac';
import { requireStoreAdmin } from '@modules/commerce/store/store.shared';
import { requireHuman, type CaptchaCarrier } from '@modules/platform/captcha/captcha.guard';
import { newsletterService } from './newsletter.service';

const ADMIN_ROLES = ['SUPER_ADMIN', 'CITY_ADMIN', 'WEBSITE_MANAGER'];

export const newsletterResolvers = {
  Query: {
    newsletterSubscribers: (_p: unknown, _a: unknown, ctx: GraphQLContext) => {
      requireRole(ctx, ADMIN_ROLES);
      return newsletterService.list();
    },
    newsletterSubscribersTable: (_p: unknown, args: { query?: any }, ctx: GraphQLContext) => {
      requireRole(ctx, ADMIN_ROLES);
      return newsletterService.table(args.query);
    },
    storeNewsletterSubscribersTable: (_p: unknown, args: { query?: TableQueryInput }, ctx: GraphQLContext) => {
      requireStoreAdmin(ctx);
      return newsletterService.storeTable(args.query);
    },
  },
  Mutation: {
    subscribeNewsletter: (
      _p: unknown,
      args: { input: { email: string; source?: string; consent_wording?: string | null } & CaptchaCarrier },
      ctx: GraphQLContext
    ) => {
      requireHuman(ctx, args.input);
      return newsletterService.subscribe(args.input);
    },
    unsubscribeNewsletter: (_p: unknown, args: { email: string }) =>
      newsletterService.unsubscribe(args.email),
  },
};
