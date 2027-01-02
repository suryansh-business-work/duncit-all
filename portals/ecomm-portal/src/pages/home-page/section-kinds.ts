import type { ProductSource, SectionKind } from './queries';

/** What each kind of home section is called. */
export const SECTION_KIND_KEYS: Record<SectionKind, string> = {
  HERO_SLIDER: 'ecommPortal.homePage.kindHeroSlider',
  PET_TYPES: 'ecommPortal.homePage.kindPetTypes',
  CATEGORY_GRID: 'ecommPortal.homePage.kindCategoryGrid',
  CATEGORY_ICONS: 'ecommPortal.homePage.kindCategoryIcons',
  COLLECTION_CAROUSEL: 'ecommPortal.homePage.kindCollectionCarousel',
  PRODUCT_SLIDER: 'ecommPortal.homePage.kindProductSlider',
  FLASH_SALE: 'ecommPortal.homePage.kindFlashSale',
  PROMO_BANNERS: 'ecommPortal.homePage.kindPromoBanners',
  PRODUCT_FEATURE: 'ecommPortal.homePage.kindProductFeature',
  PACK_VALUE: 'ecommPortal.homePage.kindPackValue',
  PET_PODS: 'ecommPortal.homePage.kindPetPods',
  RANGE_SHOWCASE: 'ecommPortal.homePage.kindRangeShowcase',
  BRANDS: 'ecommPortal.homePage.kindBrands',
  USP_STRIP: 'ecommPortal.homePage.kindUspStrip',
  EARN_PROMO: 'ecommPortal.homePage.kindEarnPromo',
  NEWSLETTER: 'ecommPortal.homePage.kindNewsletter',
  FREE_DELIVERY: 'ecommPortal.homePage.kindFreeDelivery',
  PAGE_INTRO: 'ecommPortal.homePage.kindPageIntro',
  FAQS: 'ecommPortal.homePage.kindFaqs',
  PRODUCT_TABS: 'ecommPortal.homePage.kindProductTabs',
  TRUST_BAND: 'ecommPortal.homePage.kindTrustBand',
  VIDEO: 'ecommPortal.homePage.kindVideo',
  BLOG: 'ecommPortal.homePage.kindBlog',
  REVIEWS: 'ecommPortal.homePage.kindReviews',
  COMBOS: 'ecommPortal.homePage.kindCombos',
  BREEDS: 'ecommPortal.homePage.kindBreeds',
};

/** What each kind draws, in one line — under its name in the kind picker. */
export const SECTION_KIND_HINT_KEYS: Record<SectionKind, string> = {
  HERO_SLIDER: 'ecommPortal.homePage.hintHeroSlider',
  PET_TYPES: 'ecommPortal.homePage.hintPetTypes',
  CATEGORY_GRID: 'ecommPortal.homePage.hintCategoryGrid',
  CATEGORY_ICONS: 'ecommPortal.homePage.hintCategoryIcons',
  COLLECTION_CAROUSEL: 'ecommPortal.homePage.hintCollectionCarousel',
  PRODUCT_SLIDER: 'ecommPortal.homePage.hintProductSlider',
  FLASH_SALE: 'ecommPortal.homePage.hintFlashSale',
  PROMO_BANNERS: 'ecommPortal.homePage.hintPromoBanners',
  PRODUCT_FEATURE: 'ecommPortal.homePage.hintProductFeature',
  PACK_VALUE: 'ecommPortal.homePage.hintPackValue',
  PET_PODS: 'ecommPortal.homePage.hintPetPods',
  RANGE_SHOWCASE: 'ecommPortal.homePage.hintRangeShowcase',
  BRANDS: 'ecommPortal.homePage.hintBrands',
  USP_STRIP: 'ecommPortal.homePage.hintUspStrip',
  EARN_PROMO: 'ecommPortal.homePage.hintEarnPromo',
  NEWSLETTER: 'ecommPortal.homePage.hintNewsletter',
  FREE_DELIVERY: 'ecommPortal.homePage.hintFreeDelivery',
  PAGE_INTRO: 'ecommPortal.homePage.hintPageIntro',
  FAQS: 'ecommPortal.homePage.hintFaqs',
  PRODUCT_TABS: 'ecommPortal.homePage.hintProductTabs',
  TRUST_BAND: 'ecommPortal.homePage.hintTrustBand',
  VIDEO: 'ecommPortal.homePage.hintVideo',
  BLOG: 'ecommPortal.homePage.hintBlog',
  REVIEWS: 'ecommPortal.homePage.hintReviews',
  COMBOS: 'ecommPortal.homePage.hintCombos',
  BREEDS: 'ecommPortal.homePage.hintBreeds',
};

export const SECTION_KINDS = Object.keys(SECTION_KIND_KEYS) as SectionKind[];

/** Kinds built from slides / banners / tiles / points the operator writes. */
export const ITEM_KINDS: ReadonlySet<SectionKind> = new Set<SectionKind>([
  'HERO_SLIDER',
  'PROMO_BANNERS',
  'USP_STRIP',
  'PET_TYPES',
  'RANGE_SHOWCASE',
  'EARN_PROMO',
  'FREE_DELIVERY',
  'PAGE_INTRO',
  'PRODUCT_FEATURE',
  'CATEGORY_ICONS',
  'FAQS',
  'TRUST_BAND',
  'VIDEO',
]);

/** Kinds whose items the store draws with a separate phone picture. */
export const MOBILE_IMAGE_KINDS: ReadonlySet<SectionKind> = new Set<SectionKind>(['HERO_SLIDER', 'PROMO_BANNERS']);

/** Kinds whose item list may be left empty — the store then fills the band itself. */
export const OPTIONAL_ITEM_KINDS: ReadonlySet<SectionKind> = new Set<SectionKind>(['PET_TYPES', 'FREE_DELIVERY', 'PAGE_INTRO', 'PRODUCT_FEATURE', 'CATEGORY_ICONS']);

/** What the item editor offers for a kind that does not use every field of an item. */
export interface ItemShape {
  fields: readonly string[];
  max: number;
  addKey: string;
  emptyKey: string;
}

const buttonShape = (fields: readonly string[]): ItemShape => ({ fields, max: 1, addKey: 'ecommPortal.homePage.addButton', emptyKey: 'ecommPortal.homePage.noButton' });

/** The kinds whose items are only a button, or only some of the fields. Every other item kind edits all the fields. */
export const ITEM_SHAPES: Partial<Record<SectionKind, ItemShape>> = {
  FREE_DELIVERY: buttonShape(['cta_label', 'link']),
  PAGE_INTRO: buttonShape(['eyebrow', 'cta_label', 'link']),
  PRODUCT_FEATURE: { fields: ['title', 'subtitle'], max: 4, addKey: 'ecommPortal.homePage.addFact', emptyKey: 'ecommPortal.homePage.noFacts' },
  FAQS: { fields: ['title', 'subtitle'], max: 24, addKey: 'ecommPortal.homePage.addQuestion', emptyKey: 'ecommPortal.homePage.noItems' },
  TRUST_BAND: { fields: ['image_url', 'dark_image_url', 'title', 'subtitle'], max: 6, addKey: 'ecommPortal.homePage.addItem', emptyKey: 'ecommPortal.homePage.noItems' },
  VIDEO: {
    fields: ['video_url', 'image_url', 'dark_image_url', 'eyebrow', 'title', 'subtitle', 'cta_label', 'link'],
    max: 1,
    addKey: 'ecommPortal.homePage.addVideo',
    emptyKey: 'ecommPortal.homePage.noItems',
  },
  CATEGORY_ICONS: { fields: ['image_url', 'dark_image_url', 'title', 'link'], max: 24, addKey: 'ecommPortal.homePage.addCircle', emptyKey: 'ecommPortal.homePage.noCircles' },
};

/** A line over the item editor, for the kinds whose items need explaining. */
export const ITEM_HINT_KEYS: Partial<Record<SectionKind, string>> = {
  PET_TYPES: 'ecommPortal.homePage.petTypesItemsHint',
  FREE_DELIVERY: 'ecommPortal.homePage.buttonItemHint',
  PAGE_INTRO: 'ecommPortal.homePage.pageIntroItemHint',
  PRODUCT_FEATURE: 'ecommPortal.homePage.productFeatureItemHint',
  PROMO_BANNERS: 'ecommPortal.homePage.promoItemHint',
  FAQS: 'ecommPortal.homePage.faqsItemHint',
  TRUST_BAND: 'ecommPortal.homePage.trustItemHint',
  VIDEO: 'ecommPortal.homePage.videoItemHint',
  CATEGORY_ICONS: 'ecommPortal.homePage.circlesItemHint',
};

/** A line under the section's title, for the kinds whose title works differently. */
export const TITLE_HINT_KEYS: Partial<Record<SectionKind, string>> = {
  FREE_DELIVERY: 'ecommPortal.homePage.freeDeliveryTitleHint',
  PRODUCT_FEATURE: 'ecommPortal.homePage.productFeatureTitleHint',
  PACK_VALUE: 'ecommPortal.homePage.packValueTitleHint',
};

/** Kinds that show a chosen set of categories (none chosen = the top level). */
export const CATEGORY_KINDS: ReadonlySet<SectionKind> = new Set<SectionKind>(['CATEGORY_GRID', 'CATEGORY_ICONS']);

/** A line for the kinds the store fills by itself: where their content comes from. */
export const SELF_FILLED_KEYS: Partial<Record<SectionKind, string>> = {
  PET_PODS: 'ecommPortal.homePage.petPodsNote',
  BLOG: 'ecommPortal.homePage.blogNote',
  REVIEWS: 'ecommPortal.homePage.reviewsNote',
  COMBOS: 'ecommPortal.homePage.combosNote',
  BREEDS: 'ecommPortal.homePage.breedsNote',
};

/** The kinds that show the first few of a list the operator keeps elsewhere. */
export const LIMITED_KINDS: ReadonlySet<SectionKind> = new Set<SectionKind>(['COMBOS', 'BREEDS']);

/** Where a product slider's products come from. */
export const PRODUCT_SOURCE_KEYS: Record<ProductSource, string> = {
  MANUAL: 'ecommPortal.homePage.sourceManual',
  COLLECTION: 'ecommPortal.homePage.sourceCollection',
  CATEGORY: 'ecommPortal.homePage.sourceCategory',
  BESTSELLING: 'ecommPortal.homePage.sourceBestselling',
  NEWEST: 'ecommPortal.homePage.sourceNewest',
  DISCOUNT: 'ecommPortal.homePage.sourceDiscount',
  FEATURED: 'ecommPortal.homePage.sourceFeatured',
};

export const PRODUCT_SOURCES = Object.keys(PRODUCT_SOURCE_KEYS) as ProductSource[];
