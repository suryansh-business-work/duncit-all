import { useWatch } from 'react-hook-form';
import { Text, XStack, YStack } from 'tamagui';
import {
  PACKAGE_TYPES,
  PACKAGING_PRESETS,
  parcelWeights,
  type PackagingPreset,
} from '@duncit/utils';

import { ChipSelectField } from '@/components/create-pod/ChipSelectField';
import { DuncitButton } from '@/components/DuncitButton';
import { FormTextField } from '@/components/FormTextField';
import { FormCheckbox } from '@/forms/components/FormCheckbox';
import { useTranslation } from '@/hooks/useTranslation';
import type { ListingFormApi } from './useListingForm';

const DIMS = [
  { key: 'weight_kg', label: 'packaging.weight' },
  { key: 'length_cm', label: 'packaging.length' },
  { key: 'breadth_cm', label: 'packaging.breadth' },
  { key: 'height_cm', label: 'packaging.height' },
] as const;
type DimKey = (typeof DIMS)[number]['key'];

/** Package type, HSN code, fragile/liquid and shelf life: the product's, never one variant's. */
function ProductPackaging({ form }: Readonly<{ form: ListingFormApi }>) {
  const { t } = useTranslation();
  const { control, setValue } = form;
  const type = useWatch({ control, name: 'package_type' });
  return (
    <>
      <ChipSelectField
        label={t('packaging.packageType')}
        options={PACKAGE_TYPES.map((value) => ({ value, label: t(`packaging.type.${value}`) }))}
        value={type}
        onChange={(next) => setValue('package_type', next, { shouldDirty: true })}
        testID="listing-package-type"
      />
      <FormTextField
        control={control}
        name="hsn_code"
        label={t('packaging.hsn')}
        hint={t('packaging.hsnHint')}
        keyboardType="number-pad"
        maxLength={8}
        digitsOnly
      />
      <FormTextField
        control={control}
        name="shelf_life_days"
        label={t('packaging.shelfLife')}
        hint={t('packaging.shelfLifeHint')}
        keyboardType="number-pad"
        digitsOnly
      />
      <FormCheckbox
        control={control}
        name="is_fragile"
        label={t('packaging.fragile')}
        testID="listing-fragile"
      />
      <FormCheckbox
        control={control}
        name="is_liquid"
        label={t('packaging.liquid')}
        testID="listing-liquid"
      />
    </>
  );
}

interface Props {
  form: ListingFormApi;
  /** One variant's own parcel; null for the product's, which every variant falls back to. */
  variant: number | null;
  /** The line under the heading saying what this parcel is; none where a fold already says it. */
  note?: string;
}

/**
 * "Shipping & packaging": the packed parcel of one unit, one-press presets for
 * common packs, and what the courier will bill. Web twin: PackagingFields in
 * `@duncit/forms`.
 */
export function PackagingFields({ form, variant, note }: Readonly<Props>) {
  const { t } = useTranslation();
  const { control, setValue } = form;
  const path = <Key extends DimKey>(key: Key) =>
    variant === null ? key : (`variants.${variant}.${key}` as const);
  const testID = variant === null ? 'listing-parcel' : `listing-variant-${variant}-parcel`;
  const [weight, length, breadth, height] = useWatch({
    control,
    name: [path('weight_kg'), path('length_cm'), path('breadth_cm'), path('height_cm')],
  });
  const weights = parcelWeights({
    weight_kg: Number(weight),
    length_cm: Number(length),
    breadth_cm: Number(breadth),
    height_cm: Number(height),
  });
  const vars = { kg: weights.chargeable };

  // Written as text, exactly what typing into the box gives.
  const applyPreset = (preset: PackagingPreset) => {
    for (const { key } of DIMS) {
      setValue(path(key), String(preset[key]), { shouldDirty: true, shouldValidate: true });
    }
    if (variant === null) setValue('package_type', preset.package_type, { shouldDirty: true });
  };

  return (
    <YStack gap={12} testID={testID}>
      {note ? (
        <YStack gap={2}>
          <Text role="heading" fontSize={15} fontWeight="700" color="$color">
            {t('packaging.title')}
          </Text>
          <Text fontSize={12} color="$muted">
            {note}
          </Text>
        </YStack>
      ) : null}
      <YStack gap={8}>
        <Text fontSize={13} fontWeight="600" color="$color">
          {t('packaging.presets')}
        </Text>
        <XStack gap={8} flexWrap="wrap">
          {PACKAGING_PRESETS.map((preset) => (
            <DuncitButton
              key={preset.id}
              label={t(preset.labelKey)}
              variant="outline"
              tone="neutral"
              size="sm"
              testID={`${testID}-preset-${preset.id}`}
              onPress={() => applyPreset(preset)}
            />
          ))}
        </XStack>
      </YStack>
      <XStack flexWrap="wrap" gap={12}>
        {DIMS.map(({ key, label }) => (
          <YStack key={key} width={key === 'weight_kg' ? '100%' : '47%'}>
            <FormTextField
              control={control}
              name={path(key)}
              label={t(label)}
              keyboardType="decimal-pad"
            />
          </YStack>
        ))}
      </XStack>
      <Text
        role="status"
        fontSize={13}
        fontWeight="700"
        color="$color"
        testID={`${testID}-chargeable`}
      >
        {t('packaging.chargeable', { vars })}
      </Text>
      {weights.boxHeavier ? (
        <Text fontSize={13} color="$warning" testID={`${testID}-box-heavier`}>
          {t('packaging.boxHeavier', { vars })}
        </Text>
      ) : null}
      {variant === null ? <ProductPackaging form={form} /> : null}
    </YStack>
  );
}
