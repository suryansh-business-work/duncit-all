import { Types } from 'mongoose';
import type { GraphQLContext } from '@context';
import { requireAuth } from '@middleware/rbac';
import { ProductOrderModel } from '@modules/commerce/productOrder/productOrder.model';
import { paymentService } from '@modules/finance/payment/payment.service';
import { productReviewService } from '@modules/venues/productReview/productReview.service';
import { listedFilter, storeCatalogService, type StoreSearchInput } from './store.catalog.service';
import { StoreProductModel } from './storeProduct.model';
import { storeStorefrontService } from './store.storefront.service';
import { storePetPods } from './store.petPods.service';
import { storeLiveBanners } from './store.banners.service';
import { submitFeedback } from './store.feedback.service';
import { storeBlogPost, storeBlogPosts } from './store.blog.service';
import { myBreedVotes, nameBreed, storeBreeds, voteBreed } from './store.breeds.service';
import { storeComboBySlug, storeCombos } from './store.combos.service';
import { storeCoupons } from './store.coupons.service';
import { claimStoreOffer, storeOfferPopup } from './store.offer.service';
import { cartSuggestions, pairsOf } from './store.pairs.service';
import { storeCartService } from './store.cart.service';
import {
  storeCheckoutService,
  type StorePlaceOrderArgs,
  type StoreQuoteArgs,
} from './store.checkout.service';
import { storeOrderService } from './store.order.service';
import { storeReturnService, type ReturnRequestInput } from './store.return.service';
import { storeAutoshipService } from './store.autoship.service';
import { badInput, forbidden, notFound, sameSecret, toObjectId } from './store.shared';

/**
 * The storefront's resolvers. Thin on purpose: each hands its arguments to the
 * service that owns the rule, so the rules live in one place.
 */

type Args = Record<string, any>;
type Ctx = GraphQLContext;

/** An order its buyer (or its guest key) may read — for returns and the invoice. */
async function buyerOrder(ctx: Ctx, orderNo: string, accessKey?: string | null) {
  const order = await ProductOrderModel.findOne({ channel: 'PET_STORE', order_no: String(orderNo ?? '').trim() }).select(
    '+access_key'
  );
  if (!order) notFound('Order not found');
  if (order.buyer_id) {
    if (ctx.user?.id && String(order.buyer_id) === String(ctx.user.id)) return order;
    forbidden('Sign in with the account that placed this order');
  }
  if (accessKey && sameSecret(accessKey, order.access_key)) return order;
  forbidden('This order link is not valid');
}

/** Whether the store delivered this product to them: their review carries "Verified buyer". */
async function hasReceived(userId: string, productId: string) {
  const order = await ProductOrderModel.exists({
    channel: 'PET_STORE',
    buyer_id: new Types.ObjectId(userId),
    fulfilment_status: 'DELIVERED',
    'line_items.product_id': toObjectId(productId),
  });
  return order !== null;
}

export const storeResolvers = {
  Query: {
    storeSettings: () => storeStorefrontService.settings(),
    storeNavigation: () => storeStorefrontService.navigation(),
    storeHome: () => storeStorefrontService.home(),
    storePageSections: (_p: unknown, a: { page?: string | null }) => storeStorefrontService.pageSections(a.page),
    storeBanners: () => storeLiveBanners(),
    storeBlogPosts: (_p: unknown, a: { limit?: number | null }) => storeBlogPosts(Math.min(Math.max(a.limit ?? 60, 1), 60)),
    storeBlogPost: (_p: unknown, a: { slug: string }) => storeBlogPost(a.slug),
    storeCombos: () => storeCombos(),
    storeCombo: (_p: unknown, a: Args) => storeComboBySlug(a.slug),
    storeOfferPopup: () => storeOfferPopup(),
    storeProductPairs: (_p: unknown, a: Args) => pairsOf(a.product_id),
    storeCartSuggestions: (_p: unknown, a: Args, ctx: Ctx) => cartSuggestions(ctx, a.cart_token),
    storeCoupons: () => storeCoupons(),
    storeBreeds: () => storeBreeds(),
    storeMyBreeds: (_p: unknown, a: Args, ctx: Ctx) => myBreedVotes(ctx),
    storePetPods: (_p: unknown, a: { limit?: number | null; include_past?: boolean | null }) => storePetPods(a.limit, a.include_past),
    storeSearch: (_p: unknown, a: { input: StoreSearchInput }) => storeCatalogService.search(a.input ?? {}),
    storeProduct: (_p: unknown, a: Args) => storeCatalogService.productBySlug(a.slug),
    storeProductsByIds: (_p: unknown, a: Args) => storeCatalogService.productsByIds(a.ids ?? []),
    storeRelatedProducts: (_p: unknown, a: Args) => storeCatalogService.related(a.product_id, a.limit ?? 12),
    storeSuggest: (_p: unknown, a: Args) => storeCatalogService.suggest(a.q),
    storePetType: (_p: unknown, a: Args) => storeStorefrontService.petType(a.slug),
    storeCategory: (_p: unknown, a: Args) => storeStorefrontService.category(a.slug),
    storeCollection: (_p: unknown, a: Args) => storeStorefrontService.collection(a.slug),
    storeBrands: () => storeStorefrontService.brands(),
    storePage: (_p: unknown, a: Args) => storeStorefrontService.page(a.slug),
    storePincodeServiceable: (_p: unknown, a: Args) => storeStorefrontService.pincodeServiceable(a.pincode),
    storeDeliveryCheck: (_p: unknown, a: Args) =>
      storeStorefrontService.deliveryCheck(a.product_id, a.variant_id ?? null, a.pincode),
    storeSitemap: () => storeStorefrontService.sitemap(),
    storeProductReviews: (_p: unknown, a: Args, ctx: Ctx) =>
      productReviewService.listByProduct(a.product_id, ctx.user?.id ?? null),
    storeCart: (_p: unknown, a: Args, ctx: Ctx) => storeCartService.get(ctx, a.cart_token),
    storeWishlist: (_p: unknown, a: Args, ctx: Ctx) => storeCartService.wishlist(ctx, a.cart_token),
    storeWishlistIds: (_p: unknown, a: Args, ctx: Ctx) => storeCartService.wishlistIds(ctx, a.cart_token),
    storeCheckoutQuote: (_p: unknown, a: { input: StoreQuoteArgs }, ctx: Ctx) =>
      storeCheckoutService.quote(ctx, a.input ?? {}),
    storeOrderConfirmation: (_p: unknown, a: Args, ctx: Ctx) =>
      storeCheckoutService.confirmation(ctx, a.payment_doc_id, a.cart_token, a.access_key),
    storeMyOrders: (_p: unknown, _a: Args, ctx: Ctx) => storeOrderService.mine(ctx),
    storeOrder: (_p: unknown, a: Args, ctx: Ctx) => storeOrderService.detail(ctx, a.order_no, a.access_key),
    storeTrackOrder: (_p: unknown, a: Args) => storeOrderService.track(a.order_no, a.contact),
    storeMyReturns: (_p: unknown, _a: Args, ctx: Ctx) => storeReturnService.mine(ctx),
    storeOrderReturns: async (_p: unknown, a: Args, ctx: Ctx) => {
      const order = await buyerOrder(ctx, a.order_no, a.access_key);
      return storeReturnService.forOrder(String(order._id));
    },
    storeInvoicePdf: async (_p: unknown, a: Args, ctx: Ctx) => {
      const order = await buyerOrder(ctx, a.order_no, a.access_key);
      // Ownership is settled above, so the payment read runs as an operator's.
      return paymentService.invoicePdfBase64(String(order.payment_id), '', true);
    },
    storeMySubscriptions: (_p: unknown, _a: Args, ctx: Ctx) => storeAutoshipService.mine(ctx),
  },
  Mutation: {
    storeAddToCart: (_p: unknown, a: Args, ctx: Ctx) =>
      storeCartService.add(ctx, a.cart_token, a.product_id, a.variant_id ?? '', a.qty),
    storeAddComboToCart: (_p: unknown, a: Args, ctx: Ctx) => storeCartService.addCombo(ctx, a.cart_token, a.combo_id),
    storeRemoveComboFromCart: (_p: unknown, a: Args, ctx: Ctx) => storeCartService.removeCombo(ctx, a.cart_token, a.combo_id),
    storeClaimOffer: (_p: unknown, a: Args, ctx: Ctx) => claimStoreOffer(ctx, a.input),
    storeVoteBreed: (_p: unknown, a: Args, ctx: Ctx) => voteBreed(ctx, a.breed_id, a.voted),
    storeNameBreed: (_p: unknown, a: Args, ctx: Ctx) => nameBreed(ctx, a.name, a.pet),
    storeSetCartQty: (_p: unknown, a: Args, ctx: Ctx) =>
      storeCartService.setQty(ctx, a.cart_token, a.product_id, a.variant_id ?? '', a.qty),
    storeClearCart: (_p: unknown, a: Args, ctx: Ctx) => storeCartService.clear(ctx, a.cart_token),
    storeApplyCoupon: (_p: unknown, a: Args, ctx: Ctx) => storeCartService.applyCoupon(ctx, a.cart_token, a.code),
    storeMergeGuest: (_p: unknown, a: Args, ctx: Ctx) => storeCartService.mergeGuest(ctx, a.cart_token),
    storeToggleWishlist: (_p: unknown, a: Args, ctx: Ctx) =>
      storeCartService.toggleWishlist(ctx, a.cart_token, a.product_id),
    storeSubscribeStockAlert: (_p: unknown, a: Args, ctx: Ctx) =>
      storeCartService.subscribeStockAlert(ctx, a.product_id, a.variant_id ?? null, a.email),
    storeRecordView: (_p: unknown, a: Args) => storeCatalogService.recordView(a.product_id),
    storeRequestCodOtp: (_p: unknown, a: Args, ctx: Ctx) =>
      storeCheckoutService.requestCodOtp(ctx, a.cart_token, a.phone_extension, a.phone_number),
    storeVerifyCodOtp: (_p: unknown, a: Args) => storeCheckoutService.verifyCodOtp(a.challenge_id, a.code),
    storePlaceOrder: (_p: unknown, a: { input: StorePlaceOrderArgs }, ctx: Ctx) =>
      storeCheckoutService.place(ctx, a.input),
    storeVerifyPayment: (_p: unknown, a: Args, ctx: Ctx) => storeCheckoutService.verify(ctx, a.input),
    storeCancelOrder: (_p: unknown, a: Args, ctx: Ctx) =>
      storeOrderService.cancelMine(ctx, a.order_no, a.reason, a.access_key),
    storeRequestReturn: (_p: unknown, a: { input: ReturnRequestInput }, ctx: Ctx) =>
      storeReturnService.request(ctx, a.input),
    storeSubmitReview: async (_p: unknown, a: Args, ctx: Ctx) => {
      const user = requireAuth(ctx);
      const listed = await StoreProductModel.exists(listedFilter({ _id: toObjectId(a.input.product_id) }));
      if (!listed) badInput('That product is not in the store');
      return productReviewService.create(user.id, a.input, await hasReceived(user.id, a.input.product_id));
    },
    storeSubmitFeedback: (_p: unknown, a: Args, ctx: Ctx) => submitFeedback(requireAuth(ctx).id, a.input),
    storeCreateSubscription: (_p: unknown, a: Args, ctx: Ctx) => storeAutoshipService.create(ctx, a.input),
    storeUpdateSubscription: (_p: unknown, a: Args, ctx: Ctx) => storeAutoshipService.update(ctx, a.id, a.input ?? {}),
    storePauseSubscription: (_p: unknown, a: Args, ctx: Ctx) => storeAutoshipService.pause(ctx, a.id, a.paused),
    storeSkipSubscription: (_p: unknown, a: Args, ctx: Ctx) => storeAutoshipService.skip(ctx, a.id),
    storeCancelSubscription: (_p: unknown, a: Args, ctx: Ctx) => storeAutoshipService.cancel(ctx, a.id),
    storeSubscriptionOrderNow: (_p: unknown, a: Args, ctx: Ctx) =>
      storeAutoshipService.orderNow(ctx, a.id, a.cart_token),
  },
};
