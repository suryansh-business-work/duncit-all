import { useWatch } from 'react-hook-form';
import { Text, XStack, YStack } from 'tamagui';

import { DuncitButton } from '@/components/DuncitButton';
import { FormTextField } from '@/components/FormTextField';
import { useTranslation } from '@/hooks/useTranslation';
import type { ListingFormApi } from './useListingForm';
import { VariantImages } from './VariantImages';
import { VariantParcelFold } from './VariantParcelFold';

const SKU_MAX = 60;

interface Props {
  form: ListingFormApi;
  index: number;
  /** Off for the last one: a product always has a variant. */
  canRemove: boolean;
  onRemove: () => void;
}

/** One variant: its pictures, words, price, stock and — if it packs differently — its parcel. Web twin: VariantFields. */
export function VariantFields({ form, index, canRemove, onRemove }: Readonly<Props>) {
  const { t } = useTranslation();
  const { control } = form;
  const options = useWatch({ control, name: `variants.${index}.option_values` });
  return (
    <YStack gap={16} testID={`listing-variant-${index}`}>
      {options.length > 0 ? (
        <XStack gap={8} flexWrap="wrap">
          {options.map(({ name, value }) => (
            <Text
              key={name}
              fontSize={13}
              fontWeight="600"
              color="$color"
              backgroundColor="$soft"
              borderRadius={999}
              paddingHorizontal={12}
              paddingVertical={6}
            >
              {name}: {value}
            </Text>
          ))}
        </XStack>
      ) : (
        <FormTextField
          control={control}
          name={`variants.${index}.option_label`}
          label={t('partners.listProductsPage.variantNameEGDefault')}
        />
      )}
      <VariantImages form={form} index={index} />
      <FormTextField
        control={control}
        name={`variants.${index}.description`}
        label={t('shell.common.description')}
        hint={t('partners.listProductsPage.variantDescriptionHint')}
        multiline
        required
      />
      <XStack gap={12} alignItems="flex-start">
        <YStack flex={1}>
          <FormTextField
            control={control}
            name={`variants.${index}.unit_cost`}
            label={t('partners.listProductsPage.priceRupees')}
            keyboardType="decimal-pad"
            required
          />
        </YStack>
        <YStack flex={1}>
          <FormTextField
            control={control}
            name={`variants.${index}.mrp`}
            label={t('partners.listProductsPage.mrp')}
            keyboardType="decimal-pad"
          />
        </YStack>
      </XStack>
      <XStack gap={12} alignItems="flex-start">
        <YStack flex={1}>
          <FormTextField
            control={control}
            name={`variants.${index}.inventory_count`}
            label={t('partners.listProductsPage.stock')}
            keyboardType="number-pad"
            digitsOnly
            required
          />
        </YStack>
        <YStack flex={1}>
          <FormTextField
            control={control}
            name={`variants.${index}.sku`}
            label={t('partners.listProductsPage.variantSku')}
            autoCapitalize="characters"
            maxLength={SKU_MAX}
            format={(text) => text.toUpperCase()}
          />
        </YStack>
      </XStack>
      <Text fontSize={12} color="$muted">
        {t('partners.listProductsPage.variantSkuHint')}
      </Text>
      <VariantParcelFold form={form} index={index} />
      <DuncitButton
        label={t('partners.listProductsPage.removeVariant')}
        variant="outline"
        tone="danger"
        fullWidth
        disabled={!canRemove}
        testID={`listing-variant-${index}-remove`}
        onPress={onRemove}
      />
    </YStack>
  );
}
