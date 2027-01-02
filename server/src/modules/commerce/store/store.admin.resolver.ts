import type { GraphQLContext } from '@context';
import type { IStoreSettings } from './storeSettings.model';
import { occasionOut, storeAdminMerchService } from './store.admin.merch.service';
import { paymentService } from '@modules/finance/payment/payment.service';
import { storeAdminCatalogService } from './store.admin.catalog.service';
import { storeLinkTargets } from './store.admin.links.service';
import { storePodClubs } from './store.petPods.service';
import { storeAdminBannersService } from './store.banners.service';
import { storeAdminFeedbackService } from './store.feedback.service';
import { storeAdminBlogService } from './store.blog.service';
import { storeAdminBreedsService } from './store.breeds.service';
import { storeAdminCombosService } from './store.combos.service';
import { storeAdminOfferService } from './store.offer.service';
import { storeAdminProductsService } from './store.admin.products.service';
import { storeAdminPackagingService } from './store.admin.packaging.service';
import { storeAdminPincodeService } from './store.admin.pincode.service';
import { storeOrderService } from './store.order.service';
import { storeReturnService } from './store.return.service';
import { storeDashboardService } from './store.dashboard.service';
import { storeAutoshipService } from './store.autoship.service';
import { requireRole } from '@middleware/rbac';
import { requireStoreAdmin, iso, STORE_ADMIN_ROLES } from './store.shared';
import { googleAnalyticsService } from '@modules/platform/googleAnalytics/googleAnalytics.service';

/**
 * The ecomm portal's resolvers. Every field is gated here, before it reaches a
 * service — a hidden button in the portal is never the only thing between a
 * shopper and an operator's write.
 */

type Args = Record<string, any>;
type Ctx = GraphQLContext;

/** Wrap a resolver so it only runs for the store's operators. */
const admin =
  <A extends Args>(run: (args: A, ctx: Ctx) => unknown) =>
  (_p: unknown, args: A, ctx: Ctx) => {
    requireStoreAdmin(ctx);
    return run(args, ctx);
  };

/**
 * The store's festive windows moved to Marketing → Occasions: marketing runs
 * them with the apps' festive looks, and the store's operators keep access.
 */
const STORE_OCCASION_ROLES = [...STORE_ADMIN_ROLES, 'CITY_ADMIN', 'MARKETING_MANAGER'];

const occasions =
  <A extends Args>(run: (args: A, ctx: Ctx) => unknown) =>
  (_p: unknown, args: A, ctx: Ctx) => {
    requireRole(ctx, STORE_OCCASION_ROLES);
    return run(args, ctx);
  };

const settingsOut = (s: IStoreSettings | null) => {
  const plain = (s as any)?.toObject?.() ?? s ?? {};
  return {
    ...plain,
    social_links: (plain.social_links ?? []).map((l: Args) => ({ label: l.label, url: l.url })),
    payment_badges: (plain.payment_badges ?? []).map((b: Args) => ({ label: b.label, image_url: b.image_url })),
    nav_links: (plain.nav_links ?? []).map((l: Args) => ({ label: l.label, link: l.link })),
    footer_links: (plain.footer_links ?? []).map((l: Args) => ({ label: l.label, link: l.link })),
    pet_pod_clubs: plain.pet_pod_clubs,
    serviceable_pincodes: plain.serviceable_pincodes ?? [],
    occasions: (plain.occasions ?? []).map(occasionOut),
    updated_at: iso(plain.updated_at) ?? '',
  };
};

export const storeAdminResolvers = {
  StoreSettings: {
    ga_measurement_id: async () => (await googleAnalyticsService.tag('ECOMM')) ?? '',
    meta_pixel_id: (s: { meta_pixel_id?: string }) => s.meta_pixel_id ?? '',
  },
  Query: {
    storeOccasions: occasions(async () => (await storeAdminMerchService.occasions()).map(occasionOut)),
    storeAdminSettings: admin(async () => settingsOut(await storeAdminMerchService.settings())),
    storeAdminPetTypes: admin(() => storeAdminMerchService.petTypes()),
    storeAdminCategories: admin(() => storeAdminMerchService.categories()),
    storeAdminFacets: admin(() => storeAdminMerchService.facets()),
    storeAdminCollections: admin(() => storeAdminMerchService.collections()),
    storeAdminCollection: admin((a) => storeAdminMerchService.collection(a.id)),
    storeAdminCollectionPreview: admin((a) => storeAdminMerchService.previewCollection(a.slug)),
    storeAdminPickerProducts: admin((a) => storeAdminMerchService.productsForPicker(a.ids ?? [])),
    storeAdminSections: admin((a) => storeAdminMerchService.sections(a.page)),
    storeAdminProductsTable: admin((a) => storeAdminProductsService.table(a.query)),
    storeAdminProduct: admin((a) => storeAdminProductsService.get(a.id)),
    storeAdminWarehouses: admin(() => storeAdminProductsService.warehouses()),
    storeAdminBrands: admin(() => storeAdminMerchService.brands()),
    storeAdminFeedback: admin((a) => storeAdminFeedbackService.list(a.status)),
    storeAdminBlogPosts: admin(() => storeAdminBlogService.list()),
    storeAdminCombos: admin(() => storeAdminCombosService.list()),
    storeAdminBreeds: admin(() => storeAdminBreedsService.list()),
    storeAdminNamedBreeds: admin(() => storeAdminBreedsService.named()),
    storeAdminOfferPopup: admin(() => storeAdminOfferService.popup()),
    storeOfferContactsTable: admin((a) => storeAdminOfferService.contactsTable(a.query, a.agreed)),
    storeAdminBanners: admin((a) => storeAdminBannersService.list(a.kind)),
    storeAdminPages: admin(() => storeAdminMerchService.pages()),
    storeAdminLinkTargets: admin(() => storeLinkTargets()),
    storeAdminPodClubs: admin(() => storePodClubs()),
    storeAdminRazorpayAccounts: admin(() => storeAdminMerchService.razorpayAccounts()),
    storePaymentsTable: admin((a) => paymentService.tableForStore(a.query)),
    storePackagingExport: admin((a) => storeAdminPackagingService.exportRows(a.product_ids)),
    storeOrdersTable: admin((a) => storeOrderService.table(a.query)),
    storeAdminOrder: admin((a) => storeOrderService.adminDetail(a.id)),
    storeCustomerOrders: admin((a) => storeOrderService.forCustomer(a.email)),
    storeReturnsTable: admin((a) => storeReturnService.table(a.query)),
    storeAdminReturn: admin((a) => storeReturnService.get(a.id)),
    storeReturnsForOrder: admin((a) => storeReturnService.forOrder(a.order_id)),
    storeCustomersTable: admin((a) => storeAdminCatalogService.customersTable(a.query)),
    storeCartsTable: admin((a) => storeAdminCatalogService.cartsTable(a.query, a.abandoned_only !== false)),
    storeStockAlertsTable: admin((a) => storeAdminCatalogService.alertsTable(a.query)),
    storeReviewsTable: admin((a) => storeAdminCatalogService.reviewsTable(a.query)),
    storeCouponsTable: admin((a) => storeAdminCatalogService.couponsTable(a.query)),
    storeServiceablePincodesTable: admin((a) => storeAdminPincodeService.table(a.query)),
    storeDashboard: admin((a) => storeDashboardService.overview(Number(a.days) || 30)),
    storeSubscriptionsTable: admin((a) => storeAutoshipService.table(a.query)),
  },
  Mutation: {
    storeSaveSettings: admin(async (a, ctx) => settingsOut(await storeAdminMerchService.saveSettings(ctx, a.input))),
    storeSaveOccasions: occasions(async (a, ctx) => (await storeAdminMerchService.saveOccasions(ctx, a.input)).map(occasionOut)),
    storeSavePetType: admin((a) => storeAdminMerchService.savePetType(a.id, a.input)),
    storeDeletePetType: admin((a) => storeAdminMerchService.deletePetType(a.id)),
    storeReorderPetTypes: admin((a) => storeAdminMerchService.reorderPetTypes(a.ids)),
    storeSaveCategory: admin((a) => storeAdminMerchService.saveCategory(a.id, a.input)),
    storeDeleteCategory: admin((a) => storeAdminMerchService.deleteCategory(a.id)),
    storeReorderCategories: admin((a) => storeAdminMerchService.reorderCategories(a.ids)),
    storeSaveFacet: admin((a) => storeAdminMerchService.saveFacet(a.id, a.input)),
    storeDeleteFacet: admin((a) => storeAdminMerchService.deleteFacet(a.id)),
    storeReorderFacets: admin((a) => storeAdminMerchService.reorderFacets(a.ids)),
    storeSaveCollection: admin((a) => storeAdminMerchService.saveCollection(a.id, a.input)),
    storeDeleteCollection: admin((a) => storeAdminMerchService.deleteCollection(a.id)),
    storeReorderCollections: admin((a) => storeAdminMerchService.reorderCollections(a.ids)),
    storeSaveSection: admin((a) => storeAdminMerchService.saveSection(a.id, a.input)),
    storeDeleteSection: admin((a) => storeAdminMerchService.deleteSection(a.id)),
    storeReorderSections: admin((a) => storeAdminMerchService.reorderSections(a.ids)),
    storeSaveProduct: admin((a, ctx) => storeAdminProductsService.save(String(ctx.user?.id), a.id, a.input, a.status)),
    storeSetProductStatus: admin((a) => storeAdminProductsService.setStatus(a.ids, a.status)),
    storeBulkSetPackaging: admin((a) => storeAdminPackagingService.bulkSet(a.product_ids, a.input)),
    storeImportPackaging: admin((a) => storeAdminPackagingService.importRows(a.rows)),
    storeBulkFile: admin((a) =>
      storeAdminProductsService.bulkFile(a.product_ids, a.pet_type_ids ?? [], a.category_ids ?? [])
    ),
    storeSaveBrand: admin((a) => storeAdminMerchService.saveBrand(a.id, a.input)),
    storeDeleteBrand: admin((a) => storeAdminMerchService.deleteBrand(a.id)),
    storeReorderBrands: admin((a) => storeAdminMerchService.reorderBrands(a.ids)),
    storeSaveBanner: admin((a) => storeAdminBannersService.save(a.id, a.input)),
    storeDeleteBanner: admin((a) => storeAdminBannersService.remove(a.id)),
    storeReorderBanners: admin((a) => storeAdminBannersService.reorder(a.ids)),
    storeSetReviewStatus: admin((a) => storeAdminCatalogService.setReviewStatus(a.id, a.status)),
    storeSaveFeedback: admin((a) => storeAdminFeedbackService.save(a.id, a.input)),
    storeSetFeedbackStatus: admin((a) => storeAdminFeedbackService.setStatus(a.id, a.status)),
    storeDeleteFeedback: admin((a) => storeAdminFeedbackService.remove(a.id)),
    storeSaveBlogPost: admin((a) => storeAdminBlogService.save(a.id, a.input)),
    storeDeleteBlogPost: admin((a) => storeAdminBlogService.remove(a.id)),
    storeReorderBlogPosts: admin((a) => storeAdminBlogService.reorder(a.ids)),
    storeSaveCombo: admin((a) => storeAdminCombosService.save(a.id, a.input)),
    storeDeleteCombo: admin((a) => storeAdminCombosService.remove(a.id)),
    storeReorderCombos: admin((a) => storeAdminCombosService.reorder(a.ids)),
    storeSaveBreed: admin((a) => storeAdminBreedsService.save(a.id, a.input)),
    storeDeleteBreed: admin((a) => storeAdminBreedsService.remove(a.id)),
    storeDismissNamedBreed: admin((a) => storeAdminBreedsService.dismissNamed(a.name, a.pet)),
    storeReorderBreeds: admin((a) => storeAdminBreedsService.reorder(a.ids)),
    storeSaveOfferPopup: admin((a) => storeAdminOfferService.savePopup(a.input)),
    storeDeleteOfferContact: admin((a) => storeAdminOfferService.removeContact(a.id)),
    storeSavePage: admin((a, ctx) => storeAdminMerchService.savePage(a.id, a.input, ctx.user?.id)),
    storeDeletePage: admin((a) => storeAdminMerchService.deletePage(a.id)),
    storeReorderPages: admin((a) => storeAdminMerchService.reorderPages(a.ids)),
    storeUpdateOrderStatus: admin((a) => storeOrderService.updateStatus(a.id, a.status, a.note ?? '')),
    storeAddOrderNote: admin((a, ctx) => storeOrderService.addNote(ctx, a.id, a.text)),
    storeAdminCancelOrder: admin((a, ctx) => storeOrderService.adminCancel(ctx, a.id, a.reason, a.refund_mode)),
    storeMarkCodCollected: admin((a) => storeOrderService.markCodCollected(a.id)),
    storeCreateShipment: admin((a) => storeOrderService.createShipment(a.id)),
    storeRefreshTracking: admin((a) => storeOrderService.refreshTracking(a.id)),
    storeUpdateReturn: admin((a, ctx) => storeReturnService.update(ctx, a.id, a.input)),
    storeRemindCart: admin((a) => storeAdminCatalogService.remindCart(a.id)),
    storeSendBackInStock: admin(() => storeAdminCatalogService.sendBackInStock()),
    storeDeleteReview: admin((a) => storeAdminCatalogService.deleteReview(a.id)),
    storeReplyReview: admin((a) => storeAdminCatalogService.replyReview(a.id, a.reply)),
    storeSaveCoupon: admin((a) => storeAdminCatalogService.saveCoupon(a.id, a.input)),
    storeDeleteCoupon: admin((a) => storeAdminCatalogService.deleteCoupon(a.id)),
    storeSaveServiceablePincode: admin((a) => storeAdminPincodeService.save(a.id, a.input)),
    storeDeleteServiceablePincode: admin((a) => storeAdminPincodeService.remove(a.id)),
    storeAdminSetSubscriptionStatus: admin((a) => storeAutoshipService.adminSetStatus(a.id, a.status)),
  },
};
