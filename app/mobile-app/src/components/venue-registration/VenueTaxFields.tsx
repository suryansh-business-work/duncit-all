import { Controller, useController, useWatch, type Control } from 'react-hook-form';
import { Text, YStack } from 'tamagui';
import {
  VENUE_TAX_CATEGORIES,
  VENUE_TAX_SCHEMES,
  venueTaxNotes,
  type RegisterVenueValues,
  type VenueTaxRates,
} from '@duncit/forms/schemas';

import { FormTextField } from '@/components/FormTextField';
import { ToggleRow } from '@/components/ToggleRow';
import { SelectSheet } from '@/forms/components/SelectSheet';
import { useTranslation } from '@/hooks/useTranslation';

interface Props {
  control: Control<RegisterVenueValues>;
  /** Finance's rates, once the config has answered. */
  rates?: VenueTaxRates | null;
}

/**
 * The venue's GST declaration: its scheme (only with a GSTIN), the kind of
 * business and, for a hotel, the room rate that decides the food GST. Web twin:
 * VenueTaxFields in `@duncit/forms`.
 */
export function VenueTaxFields({ control, rates }: Readonly<Props>) {
  const { t } = useTranslation();
  const scheme = useController({ control, name: 'tax_scheme' }).field;
  const category = useController({ control, name: 'tax_category' }).field;
  const [hasGstin, tariff, optedIn] = useWatch({
    control,
    name: ['has_gstin', 'room_tariff', 'specified_premises_opted_in'],
  });
  const notes = venueTaxNotes(
    {
      tax_scheme: scheme.value,
      tax_category: category.value,
      room_tariff: tariff,
      specified_premises_opted_in: optedIn,
    },
    hasGstin,
    rates,
  );

  return (
    <YStack gap={12} testID="venue-tax-fields">
      <Text role="heading" fontSize={14} fontWeight="700" color="$color">
        {t('shell.venueTax.title')}
      </Text>
      {hasGstin ? (
        <YStack gap={4}>
          <SelectSheet
            testID="venue-tax-scheme"
            label={t('shell.venueTax.scheme')}
            value={scheme.value}
            placeholder={t('shell.venueTax.scheme')}
            options={VENUE_TAX_SCHEMES.map((value) => ({
              value,
              label: t(`shell.venueTax.schemes.${value}`),
            }))}
            onPick={scheme.onChange}
          />
          <Text fontSize={12} color="$muted">
            {t('shell.venueTax.schemeHint')}
          </Text>
        </YStack>
      ) : null}
      <YStack gap={4}>
        <SelectSheet
          testID="venue-tax-category"
          label={t('shell.venueTax.category')}
          value={category.value}
          placeholder={t('shell.venueTax.category')}
          options={VENUE_TAX_CATEGORIES.map((value) => ({
            value,
            label: t(`shell.venueTax.categories.${value}`),
          }))}
          onPick={category.onChange}
        />
        <Text fontSize={12} color="$muted">
          {t('shell.venueTax.categoryHint')}
        </Text>
      </YStack>
      {category.value === 'HOTEL' ? (
        <>
          <FormTextField
            control={control}
            name="room_tariff"
            label={t('shell.venueTax.roomTariff')}
            hint={t('shell.venueTax.roomTariffHint')}
            keyboardType="numeric"
          />
          <Controller
            control={control}
            name="specified_premises_opted_in"
            render={({ field }) => (
              <ToggleRow
                testID="venue-tax-opted-in"
                label={t('shell.venueTax.optedIn')}
                hint={t('shell.venueTax.optedInHint')}
                value={field.value}
                onChange={field.onChange}
              />
            )}
          />
        </>
      ) : null}
      {notes.map((note) => (
        <Text
          key={note.key}
          role="status"
          fontSize={12}
          color={note.severity === 'warning' ? '$warning' : '$muted'}
        >
          {t(note.key, { vars: note.vars })}
        </Text>
      ))}
    </YStack>
  );
}
