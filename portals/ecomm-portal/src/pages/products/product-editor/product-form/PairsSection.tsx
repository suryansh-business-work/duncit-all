import { useTranslation } from '@duncit/shell';
import { SectionCard } from '@duncit/ui';
import ProductPicker from '../../../../components/ProductPicker';
import { MAX_PAIRS, type ProductControl } from './product.types';

/** The products offered beside this one, and in a cart that holds it. */
export default function PairsSection({ control }: Readonly<{ control: ProductControl }>) {
  const { t } = useTranslation();
  return (
    <SectionCard title={t('ecommPortal.productEditor.pairs')} subtitle={t('ecommPortal.productEditor.pairsHint', { vars: { max: MAX_PAIRS } })}>
      <ProductPicker control={control} name="pairs_with" max={MAX_PAIRS} />
    </SectionCard>
  );
}
