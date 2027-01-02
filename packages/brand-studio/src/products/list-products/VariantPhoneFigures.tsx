import { Box, Stack } from '@mui/material';
import Inventory2Icon from '@mui/icons-material/Inventory2';
import { useFormState, type Control, type Path, type UseFormSetValue } from 'react-hook-form';
import { RhfTextField } from '@duncit/forms';
import { useTranslation } from '@duncit/app-settings';
import type { ProductListingValues } from './list-products.types';
import PackagingSection from './PackagingSection';
import { OptionalFold } from '@duncit/ad-request-form';
import { skuSlotProps } from './variant-sku';

interface Props {
  control: Control<ProductListingValues>;
  index: number;
  setValue: UseFormSetValue<ProductListingValues>;
}

const PARCEL_KEYS = ['weight_kg', 'length_cm', 'breadth_cm', 'height_cm'] as const;
const TWO_UP = { display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 1.5, alignItems: 'start' } as const;
const DECIMAL = { htmlInput: { min: 0, step: 0.1, inputMode: 'decimal' as const } };

/** One variant's figures two-up and its parcel folded away, as on native. */
export default function VariantPhoneFigures({ control, index, setValue }: Readonly<Props>) {
  const { t } = useTranslation();
  const { errors } = useFormState({ control, name: `variants.${index}` });
  const invalid = PARCEL_KEYS.some((key) => Boolean(errors.variants?.[index]?.[key]));
  const nm = (field: string) => `variants.${index}.${field}` as Path<ProductListingValues>;
  return (
    <Stack spacing={2}>
      <Box sx={TWO_UP}>
        <RhfTextField control={control} name={nm('unit_cost')} label={t('partners.listProductsPage.priceRupees')} type="number" slotProps={DECIMAL} />
        <RhfTextField control={control} name={nm('mrp')} label={t('partners.listProductsPage.mrp')} type="number" slotProps={DECIMAL} />
      </Box>
      <Box sx={TWO_UP}>
        <RhfTextField control={control} name={nm('inventory_count')} label={t('partners.listProductsPage.stock')} type="number" slotProps={DECIMAL} />
        <RhfTextField
          control={control}
          name={nm('sku')}
          label={t('partners.listProductsPage.variantSku')}
          hint={t('partners.listProductsPage.variantSkuHint')}
          slotProps={skuSlotProps(index)}
        />
      </Box>
      <OptionalFold
        testId={`variant-${index}-parcel-fold`}
        icon={<Inventory2Icon />}
        title={t('packaging.title')}
        hint={t('partners.listProductsPage.variantParcelHint')}
        forceOpen={invalid}
      >
        <PackagingSection
          control={control}
          setValue={setValue}
          prefix={`variants.${index}.`}
          productFields={false}
        />
      </OptionalFold>
    </Stack>
  );
}
