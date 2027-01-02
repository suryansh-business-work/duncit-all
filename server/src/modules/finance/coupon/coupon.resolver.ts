import { couponService } from './coupon.service';
import { createCouponSchema, updateCouponSchema, couponPreviewSchema } from './coupon.validator';
import { loadPodSummary } from '@modules/pods/pod/pod.loaders';
import type { IdLike } from '@utils/request-cache';
import type { GraphQLContext } from '@context';
import { LOYALTY_ADMIN_READ, LOYALTY_ADMIN_WRITE, requireAuth, requireRole } from '@middleware/rbac';
import { validate } from '@utils/validate';
import { assertPodFinanceScope } from '../financeScope';
import { financeTargets } from '../financeScope.targets';
import { consoleReaders } from '@modules/portals/console-access';

/** The coupons console lives in the Loyalty portal, so its writers write here.
 * The admin roles stay because Admin still manages the offer codes of a single
 * pod from that pod's detail page, Finance because a coupon is money off an
 * order, and MARKETING_MANAGER because campaigns are built on these codes. */
const ADMIN_RW = [
  ...new Set([...LOYALTY_ADMIN_WRITE, 'CITY_ADMIN', 'ZONAL_ADMIN', 'MARKETING_MANAGER']),
];

/** The same people, plus the Loyalty console's reading seats. */
const ADMIN_READ = [...new Set([...ADMIN_RW, ...LOYALTY_ADMIN_READ])];

/** The pod page's Offer codes table is a READ the Pods console makes too (see
 * `console-access.ts`). Like every coupon read it is not city-scoped; writes
 * stay with ADMIN_RW. */
const POD_PAGE_READ = [...new Set([...ADMIN_RW, ...consoleReaders('POD')])];

export const couponResolvers = {
  Coupon: {
    pod: (parent: { pod_id?: IdLike }, _a: unknown, ctx: GraphQLContext) => loadPodSummary(ctx, parent.pod_id),
  },
  Query: {
    coupons: (_p: unknown, args: { filter?: any }, ctx: GraphQLContext) => {
      requireRole(ctx, ADMIN_READ);
      return couponService.list(args.filter);
    },
    couponsTable: (_p: unknown, args: { query?: any }, ctx: GraphQLContext) => {
      requireRole(ctx, ADMIN_READ);
      return couponService.table(args.query);
    },
    coupon: (_p: unknown, args: { id: string }, ctx: GraphQLContext) => {
      requireRole(ctx, ADMIN_READ);
      return couponService.getById(args.id);
    },
    couponStats: (_p: unknown, args: { id: string }, ctx: GraphQLContext) => {
      requireRole(ctx, ADMIN_READ);
      return couponService.stats(args.id);
    },
    couponRedemptionsTable: (
      _p: unknown,
      args: { id: string; query?: any },
      ctx: GraphQLContext
    ) => {
      requireRole(ctx, ADMIN_READ);
      return couponService.redemptionsTable(args.id, args.query);
    },
    couponsForPod: (_p: unknown, args: { pod_id: string }, ctx: GraphQLContext) => {
      requireRole(ctx, ADMIN_READ);
      return couponService.listForPod(args.pod_id);
    },
    couponsForPodTable: (_p: unknown, args: { pod_id: string; query?: any }, ctx: GraphQLContext) => {
      requireRole(ctx, POD_PAGE_READ);
      return couponService.tableForPod(args.pod_id, args.query);
    },
    availableCouponsForPod: (_p: unknown, args: { pod_id?: string }, ctx: GraphQLContext) =>
      couponService.listAvailableForPod(args.pod_id ?? null, ctx.user?.id),
    previewCoupon: async (_p: unknown, args: { input: any }, ctx: GraphQLContext) => {
      const u = requireAuth(ctx);
      const input = await validate(couponPreviewSchema, args.input);
      return couponService.preview(input, u.id);
    },
  },
  Mutation: {
    // A coupon is money off. A city/zone admin manages the offer codes of their
    // own city's pods; a GLOBAL or STORE code reaches every city, so it stays
    // with the unscoped roles.
    createCoupon: async (_p: unknown, args: { input: any }, ctx: GraphQLContext) => {
      requireRole(ctx, ADMIN_RW);
      const input = await validate(createCouponSchema, args.input);
      await assertPodFinanceScope(ctx, ADMIN_RW, () => (input.scope === 'POD' ? [input.pod_id] : []));
      return couponService.create(input);
    },
    updateCoupon: async (_p: unknown, args: { id: string; input: any }, ctx: GraphQLContext) => {
      requireRole(ctx, ADMIN_RW);
      const input = await validate(updateCouponSchema, args.input);
      await assertPodFinanceScope(ctx, ADMIN_RW, () => financeTargets.couponUpdate(args.id, input));
      return couponService.update(args.id, input);
    },
    deleteCoupon: async (_p: unknown, args: { id: string }, ctx: GraphQLContext) => {
      requireRole(ctx, ADMIN_RW);
      await assertPodFinanceScope(ctx, ADMIN_RW, () => financeTargets.coupon(args.id));
      return couponService.remove(args.id);
    },
  },
};
