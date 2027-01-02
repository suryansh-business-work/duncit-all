import type { GraphQLContext } from '@context';
import { requireAuth, requireRole } from '@middleware/rbac';
import { userDisplayOf } from '@modules/access/user/user.display';
import { inventoryService } from './inventory.service';
import { productReviewService } from '../productReview/productReview.service';
import { ADMIN_RW } from './inventory.roles';
import { podShopTermsService } from '@modules/commerce/podShopPolicy/podShopTerms.service';

export { ADMIN_RW } from './inventory.roles';

export const inventoryResolvers = {
  InventoryProduct: {
    // Resolved lazily — only the Pod Shop catalogue query requests it, so other
    // InventoryProduct reads pay nothing.
    review_summary: (parent: { id?: string; _id?: unknown }) =>
      productReviewService.summary(String(parent.id ?? parent._id)),
    /**
     * Who last touched this product, resolved from `last_updated_by_id`.
     *
     * A field resolver rather than a change to `inventoryProductToPub`: that
     * shaper has 22 call sites and is used inside `.map()` in nine of them, so
     * making it async to fetch a label almost nobody selects would be a lot of
     * churn and one missed `await` away from a promise rendered as a name.
     * This runs only when the field is actually requested.
     *
     * The stored `last_updated_by_name` was the actor's EMAIL, copied off the
     * JWT — it went stale on a profile change and showed an address where the
     * column says "name".
     */
    last_updated_by_name: async (parent: { last_updated_by_id?: string | null }) =>
      parent.last_updated_by_id ? (await userDisplayOf(parent.last_updated_by_id)).name : '',
    /**
     * Who reviewed the listing.
     *
     * Resolved, unlike its `listing_submitted_by_name` sibling — that one is a
     * searchField on the listing-requests table and Mongo cannot search a value
     * that is not on the row, so it stays stored and is refreshed by
     * `syncUserMirrors` instead.
     */
    listing_reviewed_by_name: async (parent: { listing_reviewed_by_id?: string | null }) =>
      parent.listing_reviewed_by_id ? (await userDisplayOf(parent.listing_reviewed_by_id)).name : '',
  },
  Query: {
    inventoryProducts: async (
      _p: unknown,
      args: { search?: string; activeOnly?: boolean; status?: string; ownership?: string },
      ctx: GraphQLContext
    ) => {
      requireRole(ctx, ADMIN_RW);
      return inventoryService.list(args);
    },
    inventoryProductsTable: async (_p: unknown, args: { query?: any }, ctx: GraphQLContext) => {
      requireRole(ctx, ADMIN_RW);
      return inventoryService.table(args.query);
    },
    marketplaceBrandProducts: async (
      _p: unknown,
      args: { brand_doc_id: string },
      ctx: GraphQLContext
    ) => {
      requireRole(ctx, ADMIN_RW);
      return inventoryService.listMarketplaceBrandProducts(args.brand_doc_id);
    },
    marketplaceBrandProductsTable: async (
      _p: unknown,
      args: { brand_doc_id: string; query?: any },
      ctx: GraphQLContext
    ) => {
      requireRole(ctx, ADMIN_RW);
      return inventoryService.marketplaceBrandProductsTable(args.brand_doc_id, args.query);
    },
    productListingRequests: async (
      _p: unknown,
      args: { status?: string },
      ctx: GraphQLContext
    ) => {
      requireRole(ctx, ADMIN_RW);
      return inventoryService.listProductRequests(args.status ?? null);
    },
    productListingRequestsTable: async (_p: unknown, args: { query?: any }, ctx: GraphQLContext) => {
      requireRole(ctx, ADMIN_RW);
      return inventoryService.productListingRequestsTable(args.query);
    },
    myProductListings: async (_p: unknown, args: { brand_id?: string | null }, ctx: GraphQLContext) => {
      requireAuth(ctx);
      return inventoryService.listMyProductListings(ctx.user, args.brand_id);
    },
    myProductListingsTable: async (
      _p: unknown,
      args: { brand_id?: string | null; query?: any },
      ctx: GraphQLContext
    ) => {
      requireAuth(ctx);
      return inventoryService.myProductListingsTable(ctx.user, args.brand_id, args.query);
    },
    myProductAnalytics: async (_p: unknown, args: { product_doc_id: string }, ctx: GraphQLContext) => {
      requireAuth(ctx);
      return inventoryService.myProductAnalytics(args.product_doc_id, ctx.user);
    },
    availablePodProducts: async (
      _p: unknown,
      args: {
        super_category_id?: string | null;
        category_id?: string | null;
        sub_category_id?: string | null;
        delivery_pincode?: string | null;
      },
      ctx: GraphQLContext
    ) => {
      requireAuth(ctx);
      return inventoryService.listAvailablePodProducts(args);
    },
    inventoryProduct: async (_p: unknown, args: { product_doc_id: string }, ctx: GraphQLContext) => {
      requireRole(ctx, ADMIN_RW);
      return inventoryService.getById(args.product_doc_id);
    },
    // Any signed-in user can read a single product's public details (name, brand,
    // description, images) — used by the product-detail view on a pod's shop.
    publicInventoryProduct: async (
      _p: unknown,
      args: { product_doc_id: string },
      ctx: GraphQLContext
    ) => {
      requireAuth(ctx);
      return podShopTermsService.asSold(await inventoryService.getById(args.product_doc_id));
    },
    inventoryActivityLogs: async (
      _p: unknown,
      args: { product_doc_id: string; limit?: number },
      ctx: GraphQLContext
    ) => {
      requireRole(ctx, ADMIN_RW);
      return inventoryService.listActivityLogs(args.product_doc_id, args.limit ?? 100);
    },
    inventoryStockMovements: async (
      _p: unknown,
      args: { product_doc_id: string; limit?: number },
      ctx: GraphQLContext
    ) => {
      requireRole(ctx, ADMIN_RW);
      return inventoryService.listStockMovements(args.product_doc_id, args.limit ?? 100);
    },
    inventoryAnalytics: async (
      _p: unknown,
      args: { product_doc_id: string; days?: number },
      ctx: GraphQLContext
    ) => {
      requireRole(ctx, ADMIN_RW);
      return inventoryService.analytics(args.product_doc_id, args.days ?? 30);
    },
    inventoryProductLinkedPods: async (
      _p: unknown,
      args: { product_doc_id: string },
      ctx: GraphQLContext
    ) => {
      requireRole(ctx, ADMIN_RW);
      return inventoryService.listLinkedPods(args.product_doc_id);
    },
    // Any signed-in buyer can list the pods that stock a product — the per-pod
    // purchase context to add it to the cart from the catalogue / product detail.
    podsForProduct: async (
      _p: unknown,
      args: { product_doc_id: string },
      ctx: GraphQLContext
    ) => {
      requireAuth(ctx);
      return inventoryService.podsForProduct(args.product_doc_id);
    },
  },
  Mutation: {
    createInventoryProduct: async (_p: unknown, args: { input: any }, ctx: GraphQLContext) => {
      requireRole(ctx, ADMIN_RW);
      return inventoryService.create(args.input, ctx.user);
    },
    submitProductListing: async (_p: unknown, args: { input: any }, ctx: GraphQLContext) => {
      requireAuth(ctx);
      return inventoryService.submitProductListing(args.input, ctx.user);
    },
    updateMyProductListing: async (
      _p: unknown,
      args: { product_doc_id: string; input: any },
      ctx: GraphQLContext
    ) => {
      requireAuth(ctx);
      return inventoryService.updateMyProductListing(args.product_doc_id, args.input, ctx.user);
    },
    updateMyProductListingQuantity: async (
      _p: unknown,
      args: { product_doc_id: string; inventory_count: number },
      ctx: GraphQLContext
    ) => {
      requireAuth(ctx);
      return inventoryService.updateMyProductListingQuantity(args.product_doc_id, args.inventory_count, ctx.user);
    },
    updateMyProductSettings: async (
      _p: unknown,
      args: {
        product_doc_id: string;
        low_stock_alert: number;
        notify_low_stock: boolean;
        return_window_days?: number | null;
        country_of_origin?: string | null;
        importer_details?: string | null;
        warranty_terms?: string | null;
        return_shipping?: string | null;
      },
      ctx: GraphQLContext
    ) => {
      requireAuth(ctx);
      return inventoryService.updateMyProductSettings(
        args.product_doc_id,
        args.low_stock_alert,
        args.notify_low_stock,
        ctx.user,
        args.return_window_days,
        {
          country_of_origin: args.country_of_origin,
          importer_details: args.importer_details,
          warranty_terms: args.warranty_terms,
          return_shipping: args.return_shipping,
        }
      );
    },
    deleteMyProductListing: async (_p: unknown, args: { product_doc_id: string }, ctx: GraphQLContext) => {
      requireAuth(ctx);
      return inventoryService.deleteMyProductListing(args.product_doc_id, ctx.user);
    },
    setMyProductListingActive: async (
      _p: unknown,
      args: { product_doc_id: string; active: boolean },
      ctx: GraphQLContext
    ) => {
      requireAuth(ctx);
      return inventoryService.setMyProductListingActive(args.product_doc_id, args.active, ctx.user);
    },
    recordProductView: async (_p: unknown, args: { product_doc_id: string }, ctx: GraphQLContext) => {
      requireAuth(ctx);
      return inventoryService.recordProductView(args.product_doc_id);
    },
    recordProductClick: async (
      _p: unknown,
      args: { product_doc_id: string; variant_id?: string | null },
      ctx: GraphQLContext
    ) => {
      requireAuth(ctx);
      return inventoryService.recordProductClick(args.product_doc_id, args.variant_id);
    },
    reviewProductListing: async (
      _p: unknown,
      args: { product_doc_id: string; status: string; notes?: string; commission_pct?: number },
      ctx: GraphQLContext
    ) => {
      requireRole(ctx, ADMIN_RW);
      return inventoryService.reviewProductListing(
        args.product_doc_id,
        args.status,
        args.notes,
        ctx.user,
        args.commission_pct
      );
    },
    updateInventoryProduct: async (
      _p: unknown,
      args: { product_doc_id: string; input: any },
      ctx: GraphQLContext
    ) => {
      requireRole(ctx, ADMIN_RW);
      return inventoryService.update(args.product_doc_id, args.input, ctx.user);
    },
    deleteInventoryProduct: async (_p: unknown, args: { product_doc_id: string }, ctx: GraphQLContext) => {
      requireRole(ctx, ADMIN_RW);
      return inventoryService.remove(args.product_doc_id, ctx.user);
    },
    permanentlyDeleteInventoryProduct: async (
      _p: unknown,
      args: { product_doc_id: string },
      ctx: GraphQLContext
    ) => {
      requireRole(ctx, ADMIN_RW);
      return inventoryService.permanentlyDelete(args.product_doc_id, ctx.user);
    },
    archiveInventoryProduct: async (
      _p: unknown,
      args: { product_doc_id: string },
      ctx: GraphQLContext
    ) => {
      requireRole(ctx, ADMIN_RW);
      return inventoryService.archive(args.product_doc_id, ctx.user);
    },
    restoreInventoryProduct: async (
      _p: unknown,
      args: { product_doc_id: string },
      ctx: GraphQLContext
    ) => {
      requireRole(ctx, ADMIN_RW);
      return inventoryService.restore(args.product_doc_id, ctx.user);
    },
    setInventoryProductActive: async (
      _p: unknown,
      args: { product_doc_id: string; active: boolean },
      ctx: GraphQLContext
    ) => {
      requireRole(ctx, ADMIN_RW);
      return inventoryService.setProductActive(args.product_doc_id, args.active, ctx.user);
    },
    duplicateInventoryProduct: async (
      _p: unknown,
      args: { product_doc_id: string },
      ctx: GraphQLContext
    ) => {
      requireRole(ctx, ADMIN_RW);
      return inventoryService.duplicate(args.product_doc_id, ctx.user);
    },
    recordInventoryStockMovement: async (
      _p: unknown,
      args: { product_doc_id: string; input: { type: string; quantity: number; reason?: string } },
      ctx: GraphQLContext
    ) => {
      requireRole(ctx, ADMIN_RW);
      return inventoryService.recordStockMovement(args.product_doc_id, args.input, ctx.user);
    },
    generateInventorySku: async (_p: unknown, _a: unknown, ctx: GraphQLContext) => {
      requireRole(ctx, ADMIN_RW);
      return inventoryService.generateSku();
    },
  },
};
