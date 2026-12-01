import { useController, type Control } from 'react-hook-form';
import { XStack, YStack } from 'tamagui';

import { DateField } from '@/components/DateField';
import { DuncitButton } from '@/components/DuncitButton';
import { useTranslation } from '@/hooks/useTranslation';
import type { LeadListFilterValues } from './lead-list-filters.types';

interface DateEndProps {
  control: Control<LeadListFilterValues>;
  name: `${'followUp' | 'created'}.${'from' | 'to'}`;
  label: string;
  testID: string;
}

/** One end of a date range: the phone's picker, and a way to clear it. */
function DateEnd({ control, name, label, testID }: Readonly<DateEndProps>) {
  const { t } = useTranslation();
  const { field, fieldState } = useController({ control, name });
  return (
    <YStack gap="$1">
      <DateField
        label={label}
        value={field.value}
        onChange={field.onChange}
        placeholder={t('shell.table.any')}
        error={fieldState.error?.message}
        testID={testID}
      />
      {field.value ? (
        <XStack justifyContent="flex-end">
          <DuncitButton
            label={t('shell.common.clear')}
            accessibilityLabel={`${t('shell.common.clear')} ${label}`}
            onPress={() => field.onChange(null)}
            variant="ghost"
            size="sm"
            testID={`${testID}-clear`}
          />
        </XStack>
      ) : null}
    </YStack>
  );
}

/** The listing's date ranges: Follow-up and Created. */
export function LeadListRangeFields({
  control,
}: Readonly<{ control: Control<LeadListFilterValues> }>) {
  const { t } = useTranslation();
  const followUp = t('crm.leadList.followUp');
  const created = t('shell.common.created');
  return (
    <YStack gap="$3">
      <DateEnd
        control={control}
        name="followUp.from"
        label={t('shell.table.rangeFrom', { vars: { label: followUp } })}
        testID="filter-followUpFrom"
      />
      <DateEnd
        control={control}
        name="followUp.to"
        label={t('shell.table.rangeTo', { vars: { label: followUp } })}
        testID="filter-followUpTo"
      />
      <DateEnd
        control={control}
        name="created.from"
        label={t('shell.table.rangeFrom', { vars: { label: created } })}
        testID="filter-createdFrom"
      />
      <DateEnd
        control={control}
        name="created.to"
        label={t('shell.table.rangeTo', { vars: { label: created } })}
        testID="filter-createdTo"
      />
    </YStack>
  );
}
