import type { Control } from 'react-hook-form';
import { Stack, Typography } from '@mui/material';
import { RhfTextField } from '@duncit/forms';
import { useTranslation } from '@duncit/shell';
import ProductPicker from '../../../components/ProductPicker';
import RhfMultiSelect from '../../../components/form/RhfMultiSelect';
import RhfNumberField from '../../../components/form/RhfNumberField';
import type { Option } from '../../../lib/translate';
import type { SectionKind } from '../queries';
import { CATEGORY_KINDS, ITEM_KINDS, LIMITED_KINDS, SELF_FILLED_KEYS } from '../section-kinds';
import CollectionSelect from './CollectionSelect';
import ProductSliderFields from './ProductSliderFields';
import SectionItemsEditor from './SectionItemsEditor';
import { TIER_MAX, TIER_MIN, type HomeSectionValues } from './home-section.types';

type SectionControl = Control<HomeSectionValues>;

interface SectionKindFieldsProps {
  kind: SectionKind;
  control: SectionControl;
  collectionOptions: readonly Option[];
  categoryOptions: readonly Option[];
}

/** A flash sale: storewide or one collection, and the discount tabs it offers. */
function FlashSaleFields({ control, collectionOptions }: Readonly<{ control: SectionControl; collectionOptions: readonly Option[] }>) {
  const { t } = useTranslation();
  return (
    <Stack spacing={1}>
      <CollectionSelect control={control} options={collectionOptions} allLabel={t('ecommPortal.homePage.wholeStore')} />
      <RhfTextField
        control={control}
        name="discount_tiers"
        label={t('ecommPortal.homePage.discountTiers')}
        hint={t('ecommPortal.homePage.discountTiersHint', { vars: { min: TIER_MIN, max: TIER_MAX } })}
        required
      />
    </Stack>
  );
}

/** A product spotlight: the one product, then the figures shown beside it. */
function ProductFeatureFields({ control }: Readonly<{ control: SectionControl }>) {
  return (
    <Stack spacing={2}>
      <ProductPicker control={control} name="product_ids" max={1} withStrip />
      <SectionItemsEditor kind="PRODUCT_FEATURE" control={control} />
    </Stack>
  );
}

/** Round shortcuts: the operator's own circles, or the chosen categories when there are none. */
function CategoryIconFields({ control, categoryOptions }: Readonly<{ control: SectionControl; categoryOptions: readonly Option[] }>) {
  const { t } = useTranslation();
  return (
    <Stack spacing={2}>
      <SectionItemsEditor kind="CATEGORY_ICONS" control={control} />
      <RhfMultiSelect control={control} name="category_ids" label={t('ecommPortal.nav.categories')} options={categoryOptions} hint={t('ecommPortal.homePage.categoryIconsHint')} />
    </Stack>
  );
}

/** The part of a home section that depends on what it shows. */
export default function SectionKindFields({ kind, control, collectionOptions, categoryOptions }: Readonly<SectionKindFieldsProps>) {
  const { t } = useTranslation();
  if (kind === 'PRODUCT_FEATURE') return <ProductFeatureFields control={control} />;
  if (kind === 'PACK_VALUE') return <ProductPicker control={control} name="product_ids" max={1} />;
  if (kind === 'CATEGORY_ICONS') return <CategoryIconFields control={control} categoryOptions={categoryOptions} />;
  if (ITEM_KINDS.has(kind)) return <SectionItemsEditor kind={kind} control={control} />;
  if (kind === 'FLASH_SALE') return <FlashSaleFields control={control} collectionOptions={collectionOptions} />;
  if (kind === 'PRODUCT_SLIDER') {
    return <ProductSliderFields control={control} collectionOptions={collectionOptions} categoryOptions={categoryOptions} />;
  }
  if (kind === 'PRODUCT_TABS') return <RhfNumberField control={control} name="product_limit" label={t('ecommPortal.homePage.productLimit')} whole />;
  if (kind === 'COLLECTION_CAROUSEL') {
    return (
      <Stack spacing={1}>
        <CollectionSelect control={control} options={collectionOptions} />
        <RhfNumberField control={control} name="product_limit" label={t('ecommPortal.homePage.productLimit')} whole />
      </Stack>
    );
  }
  if (CATEGORY_KINDS.has(kind)) {
    return <RhfMultiSelect control={control} name="category_ids" label={t('ecommPortal.nav.categories')} options={categoryOptions} hint={t('ecommPortal.homePage.categoriesHint')} />;
  }
  return (
    <Stack spacing={2}>
      <Typography variant="body2" sx={{ color: 'text.secondary' }}>
        {t(SELF_FILLED_KEYS[kind] ?? 'ecommPortal.homePage.nothingElse')}
      </Typography>
      {LIMITED_KINDS.has(kind) && <RhfNumberField control={control} name="product_limit" label={t('ecommPortal.homePage.itemLimit')} whole />}
    </Stack>
  );
}
