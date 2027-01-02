import { Types } from 'mongoose';
import type { GraphQLContext } from '@context';
import { requireRole } from '@middleware/rbac';
import { InventoryProductModel } from '@modules/venues/inventory/inventory.model';
import { ADMIN_RW } from '@modules/venues/inventory/inventory.roles';
import { podShopPolicyService, type BrandPodShopPolicyInput } from './podShopPolicy.service';
import { podShopTermsService, type TermsProduct } from './podShopTerms.service';

/** The Products team runs a brand's catalogue; Finance owns what happens to its money. */
export const POD_SHOP_POLICY_ROLES = [...ADMIN_RW, 'FINANCE_MANAGER'];

const TERMS_FIELDS = 'brand_id delivery_target return_window_days free_delivery_above country_of_origin importer_details warranty_terms return_shipping';

/** One catalogue read per product across every pod row of the operation. */
const productCache = (ctx: GraphQLContext) => {
  const bag = ctx as GraphQLContext & { __podShopTermsProducts?: Map<string, Promise<TermsProduct | null>> };
  bag.__podShopTermsProducts ??= new Map();
  return bag.__podShopTermsProducts;
};

export const podShopPolicyResolvers = {
  InventoryProduct: {
    pod_shop_terms: (parent: TermsProduct) => podShopTermsService.forProduct(parent),
  },
  PodProductRequest: {
    pod_shop_terms: async (parent: { product_id?: string }, _a: unknown, ctx: GraphQLContext) => {
      const id = String(parent.product_id ?? '');
      if (!Types.ObjectId.isValid(id)) return null;
      const cache = productCache(ctx);
      if (!cache.has(id)) {
        cache.set(id, InventoryProductModel.findById(id).select(TERMS_FIELDS).lean<TermsProduct>().exec());
      }
      const product = await cache.get(id);
      return product ? podShopTermsService.forProduct(product) : null;
    },
  },
  PodShopTerms: {
    seller: (parent: { brand_id: string }) => podShopTermsService.seller(parent.brand_id),
    grievance_officer: () => podShopTermsService.grievanceOfficer(),
  },
  Query: {
    brandPodShopPolicy: (_p: unknown, args: { brand_doc_id: string }, ctx: GraphQLContext) => {
      requireRole(ctx, POD_SHOP_POLICY_ROLES);
      return podShopPolicyService.get(args.brand_doc_id);
    },
    podShopDisclosureGaps: (_p: unknown, args: { brand_doc_id?: string | null }, ctx: GraphQLContext) => {
      requireRole(ctx, POD_SHOP_POLICY_ROLES);
      return podShopPolicyService.gaps(args.brand_doc_id);
    },
  },
  Mutation: {
    saveBrandPodShopPolicy: (
      _p: unknown,
      args: { brand_doc_id: string; input: BrandPodShopPolicyInput },
      ctx: GraphQLContext
    ) => {
      const user = requireRole(ctx, POD_SHOP_POLICY_ROLES);
      return podShopPolicyService.save(args.brand_doc_id, args.input, user.id);
    },
  },
};
