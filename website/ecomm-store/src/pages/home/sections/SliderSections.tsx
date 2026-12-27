import { ProductSlider } from '../../../components/ProductSlider';
import { paths } from '../../../lib/paths';
import { useStoreT } from '../../../i18n';
import type { SectionProps } from './types';

/** Where "View all" goes: the collection, else the first category, else the whole shop. */
function sliderTarget(section: SectionProps['section']): string {
  if (section.collection) return paths.collection(section.collection.slug);
  const category = section.categories[0];
  return category ? paths.category(category.slug) : paths.shop;
}

/** PRODUCT_SLIDER: a scrolling rail of cards with quick add. */
export function ProductSliderSection({ section }: Readonly<SectionProps>) {
  const { t } = useStoreT();
  if (section.products.length === 0) return null;
  const title = section.title || t('ecommStore.home.featured');
  return (
    <ProductSlider title={title} subtitle={section.subtitle} viewAll={sliderTarget(section)} products={section.products} />
  );
}
