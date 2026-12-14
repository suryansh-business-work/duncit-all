import { GraphQLError } from 'graphql';
import { ecommBrandService } from './ecommBrand.service';
import { partnerIntegrationService, type PartnerIntegrationInput } from './partnerIntegration.service';
import type { BrandShippingMode } from './ecommBrand.model';
import { userService } from '@modules/access/user/user.service';
import type { GraphQLContext } from '@context';
import type { TableQueryInput } from '@utils/table-query';
import { hasRole, requireRole } from '@middleware/rbac';
import { brandAnalytics } from './ecommBrand.analytics';
import { brandDeliveryPincodeService } from './brandDeliveryPincode.service';
import { ADMIN_RW } from '@modules/venues/inventory/inventory.resolver';
import { InventoryProductModel } from '@modules/venues/inventory/inventory.model';

// Onboarding managers review brands; admins can too. PRODUCTS_MANAGER is the
// products portal's role — its Brands Review inbox and Catalog > Brands screens
// read/decide on brands through these resolvers.
const BRAND_REVIEW = [
  'SUPER_ADMIN',
  'CITY_ADMIN',
  'ZONAL_ADMIN',
  'ONBOARDING_MANAGER',
  'PRODUCTS_MANAGER',
];
// Permanent hard-delete is a developer-only action.
const DEVELOPER_DELETE = ['SUPER_ADMIN', 'DEVELOPERS_MANAGER'];

function uid(ctx: GraphQLContext) {
  if (!ctx.user) {
    throw new GraphQLError('Authentication required', { extensions: { code: 'UNAUTHENTICATED' } });
  }
  return ctx.user.id;
}

type Provider = 'SHIPROCKET' | 'RAZORPAY';

export const ecommBrandResolvers = {
  EcommBrand: {
    // The two halves of a brand that depend on the published Brand Consent.
    consent: (parent: any) => ecommBrandService.consentField(parent),
    completion: (parent: any) => ecommBrandService.completionField(parent),
    // .exec() returns a genuine Promise — returning the bare Mongoose Query lets
    // the GraphQL executor adopt (.then) it more than once → "Query was already
    // executed". Guard a missing id (0 products) too.
    approved_product_count: (parent: { id?: string }) => {
      if (!parent.id) return 0;
      return InventoryProductModel.countDocuments({
        brand_id: parent.id,
        ownership: 'BRAND',
        listing_review_status: 'APPROVED',
      }).exec();
    },
  },
  Query: {
    myEcommBrands: (_p: unknown, _a: unknown, ctx: GraphQLContext) =>
      ecommBrandService.listMine(uid(ctx)),
    myEcommBrandsTable: (_p: unknown, args: { query?: any }, ctx: GraphQLContext) =>
      ecommBrandService.myTable(uid(ctx), args.query),
    ecommBrands: (_p: unknown, args: { status?: string }, ctx: GraphQLContext) => {
      requireRole(ctx, BRAND_REVIEW);
      return ecommBrandService.list({ status: args.status });
    },
    ecommBrandsTable: (_p: unknown, args: { query?: any }, ctx: GraphQLContext) => {
      requireRole(ctx, BRAND_REVIEW);
      return ecommBrandService.table(args.query);
    },
    marketplaceBrands: (_p: unknown, args: { status?: string }, ctx: GraphQLContext) => {
      requireRole(ctx, ADMIN_RW);
      return ecommBrandService.list({ status: args.status ?? 'APPROVED', activeOnly: true });
    },
    marketplaceBrandsTable: (_p: unknown, args: { query?: any }, ctx: GraphQLContext) => {
      requireRole(ctx, ADMIN_RW);
      return ecommBrandService.marketplaceTable(args.query);
    },
    ecommBrand: (_p: unknown, args: { brand_doc_id: string }, ctx: GraphQLContext) => {
      requireRole(ctx, BRAND_REVIEW);
      return ecommBrandService.getById(args.brand_doc_id);
    },
    // Public brand card for the pod product-detail dialog — any signed-in user.
    // The server blanks GST/PAN/payout/contact/commission (publicCard).
    publicEcommBrand: (_p: unknown, args: { brand_doc_id: string }, ctx: GraphQLContext) => {
      uid(ctx);
      return ecommBrandService.publicCard(args.brand_doc_id);
    },
    myEcommBrand: (_p: unknown, args: { brand_doc_id: string }, ctx: GraphQLContext) =>
      ecommBrandService.myBrand(uid(ctx), args.brand_doc_id),
    // Brand-review staff read any brand; a partner only their own (myBrand
    // throws NOT_FOUND for a brand they do not own).
    brandAnalytics: async (_p: unknown, args: { brand_doc_id: string; days?: number | null }, ctx: GraphQLContext) => {
      const userId = uid(ctx);
      if (!ctx.user || !hasRole(ctx.user, BRAND_REVIEW)) await ecommBrandService.myBrand(userId, args.brand_doc_id);
      return brandAnalytics(args.brand_doc_id, args.days);
    },
    // Signed-in only: the wizard's last step and the review page both read it.
    brandConsentPolicy: (_p: unknown, _a: unknown, ctx: GraphQLContext) => {
      uid(ctx);
      return ecommBrandService.consentPolicy();
    },
    myPartnerIntegrations: (_p: unknown, args: { provider?: Provider | null }, ctx: GraphQLContext) =>
      partnerIntegrationService.listMine(uid(ctx), args.provider),
    // A brand's delivery area is managed by the products team, like its catalogue.
    brandDeliveryPincodesTable: (_p: unknown, args: { brand_doc_id: string; query?: TableQueryInput | null }, ctx: GraphQLContext) => {
      requireRole(ctx, ADMIN_RW);
      return brandDeliveryPincodeService.table(args.brand_doc_id, args.query);
    },
  },
  Mutation: {
    addBrandDeliveryPincodes: (_p: unknown, args: { brand_doc_id: string; pincodes: string[] }, ctx: GraphQLContext) => {
      requireRole(ctx, ADMIN_RW);
      return brandDeliveryPincodeService.add(args.brand_doc_id, args.pincodes, ctx.user);
    },
    removeBrandDeliveryPincodes: (_p: unknown, args: { brand_doc_id: string; ids: string[] }, ctx: GraphQLContext) => {
      requireRole(ctx, ADMIN_RW);
      return brandDeliveryPincodeService.remove(args.brand_doc_id, args.ids, ctx.user);
    },
    syncBrandDeliveryPincodes: (_p: unknown, args: { brand_doc_id: string }, ctx: GraphQLContext) => {
      requireRole(ctx, ADMIN_RW);
      return brandDeliveryPincodeService.sync(args.brand_doc_id, ctx.user);
    },
    saveEcommBrand: (_p: unknown, args: { brand_doc_id?: string | null; input: any }, ctx: GraphQLContext) =>
      ecommBrandService.save(uid(ctx), args.brand_doc_id ?? null, args.input),
    submitEcommBrand: (_p: unknown, args: { brand_doc_id: string }, ctx: GraphQLContext) =>
      ecommBrandService.submit(uid(ctx), args.brand_doc_id),
    withdrawEcommBrand: (_p: unknown, args: { brand_doc_id: string }, ctx: GraphQLContext) =>
      ecommBrandService.withdraw(uid(ctx), args.brand_doc_id),
    approveEcommBrand: (
      _p: unknown,
      args: { brand_doc_id: string; notes?: string; tags?: string[] },
      ctx: GraphQLContext
    ) => {
      requireRole(ctx, BRAND_REVIEW);
      return ecommBrandService.approve(args.brand_doc_id, args.notes, args.tags);
    },
    rejectEcommBrand: (
      _p: unknown,
      args: { brand_doc_id: string; notes: string },
      ctx: GraphQLContext
    ) => {
      requireRole(ctx, BRAND_REVIEW);
      return ecommBrandService.reject(args.brand_doc_id, args.notes);
    },
    adminUpdateEcommBrand: (
      _p: unknown,
      args: { brand_doc_id: string; input: any; status?: string },
      ctx: GraphQLContext
    ) => {
      requireRole(ctx, BRAND_REVIEW);
      return ecommBrandService.adminUpdate(args.brand_doc_id, args.input, args.status);
    },
    setBrandCommission: (
      _p: unknown,
      args: { brand_doc_id: string; product_commission_pct?: number | null; exact?: boolean | null },
      ctx: GraphQLContext
    ) => {
      // Onboarding console + finance manage the brand-level commission.
      requireRole(ctx, [...BRAND_REVIEW, 'FINANCE_MANAGER']);
      return ecommBrandService.setCommission(args.brand_doc_id, args.product_commission_pct, args.exact);
    },
    setEcommBrandActive: (
      _p: unknown,
      args: { brand_doc_id: string; active: boolean },
      ctx: GraphQLContext
    ) => {
      requireRole(ctx, BRAND_REVIEW);
      return ecommBrandService.setActive(args.brand_doc_id, args.active);
    },
    setMyEcommBrandActive: (
      _p: unknown,
      args: { brand_doc_id: string; active: boolean },
      ctx: GraphQLContext
    ) => ecommBrandService.setActiveOwned(uid(ctx), args.brand_doc_id, args.active),
    deleteEcommBrand: async (
      _p: unknown,
      args: { brand_doc_id: string; email: string; password: string },
      ctx: GraphQLContext
    ) => {
      // Developer-only permanent delete, re-confirmed with the caller's own
      // email + password (this cannot be undone).
      requireRole(ctx, DEVELOPER_DELETE);
      await userService.assertPasswordConfirmation(uid(ctx), args.email, args.password);
      return ecommBrandService.deleteBrand(args.brand_doc_id);
    },
    setBrandShippingMode: (_p: unknown, args: { brand_doc_id: string; mode: BrandShippingMode }, ctx: GraphQLContext) =>
      ecommBrandService.setShippingMode(uid(ctx), args.brand_doc_id, args.mode),
    connectBrandShiprocket: (_p: unknown, args: { brand_doc_id: string; input: any }, ctx: GraphQLContext) =>
      ecommBrandService.connectIntegration(uid(ctx), args.brand_doc_id, 'SHIPROCKET', args.input),
    connectBrandRazorpay: (_p: unknown, args: { brand_doc_id: string; input: any }, ctx: GraphQLContext) =>
      ecommBrandService.connectIntegration(uid(ctx), args.brand_doc_id, 'RAZORPAY', args.input),
    recheckBrandIntegration: (_p: unknown, args: { brand_doc_id: string; provider: Provider }, ctx: GraphQLContext) =>
      ecommBrandService.recheckIntegration(uid(ctx), args.brand_doc_id, args.provider),
    disconnectBrandIntegration: (_p: unknown, args: { brand_doc_id: string; provider: Provider }, ctx: GraphQLContext) =>
      ecommBrandService.disconnectIntegration(uid(ctx), args.brand_doc_id, args.provider),
    signBrandConsent: (_p: unknown, args: { brand_doc_id: string; signed_name: string }, ctx: GraphQLContext) =>
      ecommBrandService.signConsent(uid(ctx), args.brand_doc_id, args.signed_name),
    deleteMyEcommBrand: (_p: unknown, args: { brand_doc_id: string }, ctx: GraphQLContext) =>
      ecommBrandService.deleteMine(uid(ctx), args.brand_doc_id),
    reviewBrandIntegration: (_p: unknown, args: { brand_doc_id: string; provider: Provider }, ctx: GraphQLContext) => {
      requireRole(ctx, BRAND_REVIEW);
      return ecommBrandService.reviewIntegration(args.brand_doc_id, args.provider);
    },
    setBrandShiprocketSandbox: (_p: unknown, args: { brand_doc_id: string; sandbox: boolean }, ctx: GraphQLContext) => {
      requireRole(ctx, BRAND_REVIEW);
      return partnerIntegrationService.reviewerSetSandbox(args.brand_doc_id, args.sandbox);
    },
    adminDeleteEcommBrand: (_p: unknown, args: { brand_doc_id: string; notes?: string | null }, ctx: GraphQLContext) => {
      requireRole(ctx, BRAND_REVIEW);
      return ecommBrandService.adminDelete(args.brand_doc_id, args.notes ?? '');
    },
    savePartnerIntegration: (
      _p: unknown,
      args: { id?: string | null; provider: Provider; input: PartnerIntegrationInput },
      ctx: GraphQLContext
    ) => partnerIntegrationService.save(uid(ctx), args.id ?? null, args.provider, args.input),
    recheckPartnerIntegration: (_p: unknown, args: { id: string }, ctx: GraphQLContext) =>
      partnerIntegrationService.recheck(uid(ctx), args.id),
    deletePartnerIntegration: (_p: unknown, args: { id: string }, ctx: GraphQLContext) =>
      partnerIntegrationService.remove(uid(ctx), args.id),
    useBrandIntegration: (
      _p: unknown,
      args: { brand_doc_id: string; provider: Provider; integration_id: string },
      ctx: GraphQLContext
    ) => ecommBrandService.linkIntegration(uid(ctx), args.brand_doc_id, args.provider, args.integration_id),
  },
};
