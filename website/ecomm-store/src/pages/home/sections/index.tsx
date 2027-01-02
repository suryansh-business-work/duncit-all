import type { ComponentType } from 'react';

import type { StoreHomeSectionKind } from '../../../graphql/catalog';
import { BlogSection } from './BlogSection';
import { BreedsSection } from './BreedsSection';
import { CategoryIconsSection } from './CategoryIconsSection';
import { CollectionSection, NewsletterSection } from './ContentSections';
import { CombosSection } from './CombosSection';
import { EarnPromoSection } from './EarnPromoSection';
import { FaqsSection } from './FaqsSection';
import { FlashSale } from './flash-sale';
import { FreeDeliverySection } from './FreeDeliverySection';
import { HeroSlider } from './hero-slider';
import { PackValueSection } from './PackValueSection';
import { PageIntroSection } from './PageIntroSection';
import { PetPodsSection } from './PetPodsSection';
import { PetTypesSection } from './pet-types';
import { ProductFeatureSection } from './ProductFeatureSection';
import { PromoBannersSection } from './PromoBannersSection';
import { RangeShowcaseSection } from './RangeShowcaseSection';
import { ProductTabsSection } from './ProductTabsSection';
import { ReviewsSection } from './ReviewsSection';
import { ProductSliderSection } from './SliderSections';
import { BrandsSection, CategoryGridSection } from './TileSections';
import { TrustBandSection } from './TrustBandSection';
import type { SectionProps } from './types';
import { UspStripSection } from './UspStripSection';
import { VideoSection } from './video';

/** Which component draws each kind of section the operator arranges, on any arranged page. */
export const SECTION_RENDERERS: Record<StoreHomeSectionKind, ComponentType<SectionProps>> = {
  HERO_SLIDER: HeroSlider,
  FLASH_SALE: FlashSale,
  PET_TYPES: PetTypesSection,
  CATEGORY_GRID: CategoryGridSection,
  COLLECTION_CAROUSEL: CollectionSection,
  PROMO_BANNERS: PromoBannersSection,
  BRANDS: BrandsSection,
  USP_STRIP: UspStripSection,
  NEWSLETTER: NewsletterSection,
  PRODUCT_SLIDER: ProductSliderSection,
  CATEGORY_ICONS: CategoryIconsSection,
  RANGE_SHOWCASE: RangeShowcaseSection,
  EARN_PROMO: EarnPromoSection,
  FREE_DELIVERY: FreeDeliverySection,
  PAGE_INTRO: PageIntroSection,
  PRODUCT_FEATURE: ProductFeatureSection,
  PET_PODS: PetPodsSection,
  FAQS: FaqsSection,
  PRODUCT_TABS: ProductTabsSection,
  TRUST_BAND: TrustBandSection,
  VIDEO: VideoSection,
  BLOG: BlogSection,
  REVIEWS: ReviewsSection,
  COMBOS: CombosSection,
  BREEDS: BreedsSection,
  PACK_VALUE: PackValueSection,
};

/** One arranged section through its renderer; a kind this build does not know draws nothing. */
export function Section(props: Readonly<SectionProps>) {
  const Renderer = SECTION_RENDERERS[props.section.kind];
  return Renderer ? <Renderer {...props} /> : null;
}

export type { SectionProps } from './types';
