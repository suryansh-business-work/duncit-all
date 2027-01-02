import type { GraphQLContext } from '@context';
import { LOYALTY_ADMIN_READ, LOYALTY_ADMIN_WRITE, requireAuth, requireRole } from '@middleware/rbac';
import { validate } from '@utils/validate';
import type { TableQueryInput } from '@utils/table-query';
import { createCouponSchema } from './coupon.validator';
import { listMyCoupons } from './myCoupons';
import { timedOfferService } from './timedOffer.service';
import { sendTimedOfferSchema } from './timedOffer.validator';

export const timedOfferResolvers = {
  Query: {
    timedOffersTable: (_p: unknown, args: { query?: TableQueryInput | null }, ctx: GraphQLContext) => {
      requireRole(ctx, LOYALTY_ADMIN_READ);
      return timedOfferService.table(args.query);
    },
    myCoupons: (_p: unknown, _a: unknown, ctx: GraphQLContext) => listMyCoupons(requireAuth(ctx).id),
  },
  Mutation: {
    sendTimedOffer: async (_p: unknown, args: { input: Record<string, unknown> }, ctx: GraphQLContext) => {
      const user = requireRole(ctx, LOYALTY_ADMIN_WRITE);
      const input = await validate(sendTimedOfferSchema, args.input);
      // The coupon is held to the same rules as one made on the Coupons page.
      const coupon = await validate(createCouponSchema, {
        code: args.input.code,
        description: input.title,
        discount_pct: args.input.discount_pct,
        scope: 'GLOBAL',
        per_user_limit: args.input.per_user_limit,
        max_uses: args.input.max_uses,
        min_order_amount: args.input.min_order_amount ?? undefined,
      });
      return timedOfferService.send(input, coupon, user.id);
    },
  },
};
