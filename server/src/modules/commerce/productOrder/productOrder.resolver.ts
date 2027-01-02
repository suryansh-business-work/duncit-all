import { productOrderService } from './productOrder.service';
import { loadPodSummary } from '@modules/pods/pod/pod.loaders';
import type { IdLike } from '@utils/request-cache';
import type { GraphQLContext } from '@context';
import { hasRole, requireAuth, requireRole } from '@middleware/rbac';
import type { FulfilmentMethod, FulfilmentStatus } from './productOrder.model';
import type { ShipmentDocument } from '@modules/commerce/shiprocket/shiprocket.shipment';
import { cancelPodShopOrder, retryOrderRefund } from './productOrder.cancel';
import type { TableQueryInput } from '@utils/table-query';
import { brandProductOrderService, type ShipToInput } from './productOrder.brand';
import { loadBrandName } from './productOrder.loaders';

const OPS_RW = ['SUPER_ADMIN', 'CITY_ADMIN', 'PRODUCTS_MANAGER', 'FINANCE_MANAGER'];
// Cancelling sends money back — the Products team and Finance only.
const CANCEL_RW = ['SUPER_ADMIN', 'PRODUCTS_MANAGER', 'FINANCE_MANAGER'];
// Admin › User details reads one member's orders — the same people who read their payments there.
const USER_ORDERS_READ = ['SUPER_ADMIN', 'CITY_ADMIN', 'ZONAL_ADMIN', 'FINANCE_MANAGER', 'PRODUCTS_MANAGER'];

export const productOrderResolvers = {
  OrderLineItem: {
    brand_name: (line: { brand_id?: IdLike }, _a: unknown, ctx: GraphQLContext) => loadBrandName(ctx, line.brand_id),
  },
  ProductOrder: {
    pod: (parent: { pod_id?: IdLike }, _a: unknown, ctx: GraphQLContext) => loadPodSummary(ctx, parent.pod_id),
  },
  Query: {
    myProductOrders: (_p: unknown, _a: unknown, ctx: GraphQLContext) => {
      const u = requireAuth(ctx);
      return productOrderService.listForBuyer(u.id);
    },
    myProductOrdersForPod: (_p: unknown, args: { pod_doc_id: string }, ctx: GraphQLContext) => {
      const u = requireAuth(ctx);
      return productOrderService.listForBuyer(u.id, args.pod_doc_id);
    },
    myProductOrder: (_p: unknown, args: { id: string }, ctx: GraphQLContext) =>
      productOrderService.getForBuyer(requireAuth(ctx).id, args.id),
    productOrders: (_p: unknown, args: { filter?: any }, ctx: GraphQLContext) => {
      requireRole(ctx, OPS_RW);
      return productOrderService.list(args.filter);
    },
    productOrdersTable: (_p: unknown, args: { query?: any }, ctx: GraphQLContext) => {
      requireRole(ctx, OPS_RW);
      return productOrderService.table(args.query);
    },
    productOrder: (_p: unknown, args: { id: string }, ctx: GraphQLContext) => {
      requireRole(ctx, OPS_RW);
      return productOrderService.getById(args.id);
    },
    userProductOrdersTable: (_p: unknown, args: { user_id: string; query?: TableQueryInput | null }, ctx: GraphQLContext) => {
      requireRole(ctx, USER_ORDERS_READ);
      return productOrderService.tableForUser(args.user_id, args.query);
    },
    productOrderTracking: (_p: unknown, args: { order_no: string }, ctx: GraphQLContext) => {
      // Staff read any order's tracking; a member only an order they bought.
      const u = requireAuth(ctx);
      return productOrderService.trackingByOrderNo(args.order_no, hasRole(u, OPS_RW) ? null : u.id);
    },
    brandProductOrdersTable: (_p: unknown, args: { query?: TableQueryInput | null; brand_id?: string | null }, ctx: GraphQLContext) =>
      brandProductOrderService.table(requireAuth(ctx).id, args.query, args.brand_id),
    brandProductOrder: (_p: unknown, args: { id: string }, ctx: GraphQLContext) =>
      brandProductOrderService.get(requireAuth(ctx).id, args.id),
    deletionRefundsTable: (_p: unknown, args: { query?: TableQueryInput | null; request_id?: string | null }, ctx: GraphQLContext) => {
      requireRole(ctx, CANCEL_RW);
      return productOrderService.tableForDeletionRefunds({ requestId: args.request_id }, args.query);
    },
    myDeletionRefundsTable: (_p: unknown, args: { query?: TableQueryInput | null; brand_id?: string | null }, ctx: GraphQLContext) =>
      brandProductOrderService.deletionRefunds(requireAuth(ctx).id, args.query, args.brand_id),
  },
  Mutation: {
    advanceProductOrderStatus: (
      _p: unknown,
      args: { id: string; status: FulfilmentStatus; note?: string },
      ctx: GraphQLContext
    ) => {
      requireRole(ctx, OPS_RW);
      return productOrderService.advanceStatus(args.id, args.status, args.note ?? '');
    },
    setProductOrderFulfilmentMethod: (
      _p: unknown,
      args: { id: string; method: FulfilmentMethod },
      ctx: GraphQLContext
    ) => {
      requireRole(ctx, OPS_RW);
      return productOrderService.setFulfilmentMethod(args.id, args.method);
    },
    createProductOrderShipment: (
      _p: unknown,
      args: { id: string; pickup_location?: string },
      ctx: GraphQLContext
    ) => {
      requireRole(ctx, OPS_RW);
      return productOrderService.createShipmentForOrder(args.id, args.pickup_location);
    },
    refreshProductOrderTracking: (_p: unknown, args: { id: string }, ctx: GraphQLContext) => {
      requireRole(ctx, OPS_RW);
      return productOrderService.refreshTrackingById(args.id);
    },
    forceCancelProductOrder: async (_p: unknown, args: { id: string; reason: string }, ctx: GraphQLContext) => {
      const user = requireRole(ctx, CANCEL_RW);
      const order = await cancelPodShopOrder(args.id, { source: 'ADMIN', actor: user.email ?? user.id, reason: args.reason });
      return productOrderService.toPub(order);
    },
    retryProductOrderRefund: async (_p: unknown, args: { id: string }, ctx: GraphQLContext) => {
      requireRole(ctx, CANCEL_RW);
      return productOrderService.toPub(await retryOrderRefund(args.id));
    },
    productOrderShipmentFile: (
      _p: unknown,
      args: { ids: string[]; kind: ShipmentDocument },
      ctx: GraphQLContext
    ) => {
      requireRole(ctx, OPS_RW);
      return productOrderService.shipmentFile(args.ids, args.kind);
    },
    myProductOrderSellerInvoice: (_p: unknown, args: { id: string }, ctx: GraphQLContext) =>
      productOrderService.sellerInvoiceForBuyer(requireAuth(ctx).id, args.id),
    brandBookProductOrderShipment: (_p: unknown, args: { id: string }, ctx: GraphQLContext) =>
      brandProductOrderService.book(requireAuth(ctx).id, args.id),
    brandRefreshProductOrderTracking: (_p: unknown, args: { id: string }, ctx: GraphQLContext) =>
      brandProductOrderService.refreshTracking(requireAuth(ctx).id, args.id),
    brandUpdateProductOrderAddress: (_p: unknown, args: { id: string; address: ShipToInput }, ctx: GraphQLContext) => {
      const user = requireAuth(ctx);
      return brandProductOrderService.updateAddress(user.id, args.id, args.address, user.email ?? 'Partner');
    },
    brandProductOrderShipmentFile: (_p: unknown, args: { ids: string[]; kind: ShipmentDocument }, ctx: GraphQLContext) =>
      brandProductOrderService.shipmentFile(requireAuth(ctx).id, args.ids, args.kind),
    brandCancelProductOrder: (_p: unknown, args: { id: string; reason: string }, ctx: GraphQLContext) => {
      const user = requireAuth(ctx);
      return brandProductOrderService.cancel(user.id, args.id, args.reason, user.email ?? user.id);
    },
  },
};
