import { useState } from 'react';
import { Controller, type Control } from 'react-hook-form';
import { startOfDay } from 'date-fns';
import { Text, XStack, YStack } from 'tamagui';
import { toggleDayKey } from '@duncit/utils';

import { DuncitButton } from '@/components/DuncitButton';
import { FormTextField } from '@/components/FormTextField';
import { ChipSelectField } from '@/components/create-pod/ChipSelectField';
import { DateTimePickerField } from '@/components/venue-availability/DateTimePickerField';
import { dayKeyOf } from '@/components/venue-availability/availability-grid';
import { FieldError } from '@/forms/venue-pricing/ControlledTimeField';
import { useDateFormat } from '@/hooks/useDateFormat';
import { useTranslation } from '@/hooks/useTranslation';
import { appNow } from '@/utils/app-formatter';
import { RULE_LABEL_MAX, type DateOverridesValues } from './date-overrides.types';

interface Props {
  index: number;
  control: Control<DateOverridesValues>;
  onRemove: () => void;
}

/** The override's dates: each picked from the calendar sheet, listed, removable. */
function OverrideDates({ index, control }: Readonly<Omit<Props, 'onRemove'>>) {
  const { t } = useTranslation();
  const fmt = useDateFormat();
  const [picked, setPicked] = useState<Date | null>(null);
  const testID = `price-override-${index}-dates`;

  return (
    <Controller
      control={control}
      name={`overrides.${index}.dates`}
      render={({ field, fieldState }) => (
        <YStack gap={8}>
          <DateTimePickerField
            testID={`${testID}-picker`}
            label={t('venuePricing.rules.addDate')}
            value={picked}
            minDateTime={startOfDay(appNow())}
            onChange={(date) => {
              const ymd = dayKeyOf(date);
              if (!field.value.includes(ymd)) field.onChange(toggleDayKey(field.value, ymd));
              setPicked(null);
            }}
          />
          {field.value.length === 0 ? (
            <Text testID={`${testID}-none`} fontSize={12} color="$muted">
              {t('venuePricing.rules.noDates')}
            </Text>
          ) : (
            <XStack flexWrap="wrap" gap={6}>
              {field.value.map((ymd) => (
                <DuncitButton
                  key={ymd}
                  testID={`${testID}-${ymd}`}
                  label={fmt.formatDay(ymd)}
                  accessibilityLabel={t('partners.venueSetup.removeDate', {
                    vars: { date: fmt.formatDay(ymd) },
                  })}
                  onPress={() => field.onChange(toggleDayKey(field.value, ymd))}
                  variant="outline"
                  tone="neutral"
                  size="sm"
                />
              ))}
            </XStack>
          )}
          <FieldError message={fieldState.error?.message} testID={`${testID}-error`} />
        </YStack>
      )}
    />
  );
}

/**
 * One date override: its name, its dates, and the change on them — a percent
 * or an amount (negative = a discount). It replaces every other rule on those
 * dates, as the Partner app's Price Rules says.
 */
export function DateOverrideRow({ index, control, onRemove }: Readonly<Props>) {
  const { t } = useTranslation();
  const modes = [
    { value: 'PERCENT', label: t('venuePricing.rules.modePercent') },
    { value: 'FLAT', label: t('venuePricing.rules.modeFlat') },
  ];
  const testID = `price-override-${index}`;

  return (
    <YStack testID={testID} gap={8} padding={12} borderRadius={16} backgroundColor="$soft">
      <Text fontSize={13} fontWeight="600" color="$color">
        {t('venuePricing.rules.typeOverride')}
      </Text>
      <FormTextField
        control={control}
        name={`overrides.${index}.label`}
        label={t('venuePricing.rules.label')}
        hint={t('venuePricing.rules.labelHint')}
        maxLength={RULE_LABEL_MAX}
      />
      <OverrideDates index={index} control={control} />
      <Controller
        control={control}
        name={`overrides.${index}.mode`}
        render={({ field }) => (
          <ChipSelectField
            testID={`${testID}-mode`}
            label={t('venuePricing.rules.mode')}
            options={modes}
            value={field.value}
            onChange={field.onChange}
          />
        )}
      />
      <FormTextField
        control={control}
        name={`overrides.${index}.value`}
        label={t('venuePricing.rules.value')}
        hint={t('venuePricing.rules.valueHint')}
        keyboardType="numbers-and-punctuation"
        required
      />
      <XStack justifyContent="flex-end">
        <DuncitButton
          testID={`${testID}-remove`}
          label={t('venuePricing.rules.remove', { vars: { n: index + 1 } })}
          onPress={onRemove}
          variant="ghost"
          tone="danger"
          size="sm"
        />
      </XStack>
    </YStack>
  );
}
