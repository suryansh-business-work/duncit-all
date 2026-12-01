import { addDays, startOfDay } from 'date-fns';
import { useController } from 'react-hook-form';
import { XStack, YStack } from 'tamagui';

import { SelectChip } from '@/components/mobile/SelectChip';
import { useTranslation } from '@/hooks/useTranslation';
import { DayControl } from './fields/DayControl';
import type { LeadFieldProps } from './fields/fieldProps';

/** One-tap follow-up dates, counted in days from today (the start of that day, as the portal's date field stores it). */
export const FOLLOW_UP_DAYS = [1, 3, 7, 14] as const;

export const followUpOn = (days: number, now: Date = new Date()): string =>
  startOfDay(addDays(now, days)).toISOString();

/** The lead's next follow-up: any day, with the usual ones a tap away. */
export function FollowUpField({
  control,
  field,
}: Readonly<Pick<LeadFieldProps<'followUp'>, 'control' | 'field'>>) {
  const { t } = useTranslation();
  const { field: bound } = useController({ control, name: 'next_follow_up_date' });
  return (
    <YStack gap="$2">
      <DayControl control={control} field={field} placeholder={t('crmApp.editor.noFollowUp')} />
      <XStack flexWrap="wrap" gap="$2" role="radiogroup" aria-label={t(field.labelKey)}>
        {FOLLOW_UP_DAYS.map((days) => (
          <SelectChip
            key={days}
            label={t('crmApp.editor.inDays', { count: days, vars: { count: days } })}
            selected={bound.value === followUpOn(days)}
            onPress={() => bound.onChange(followUpOn(days))}
            testID={`follow-up-${days}`}
          />
        ))}
      </XStack>
    </YStack>
  );
}
