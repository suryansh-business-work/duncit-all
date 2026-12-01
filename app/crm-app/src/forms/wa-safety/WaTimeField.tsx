import { useController, type Control } from 'react-hook-form';
import { Text, YStack } from 'tamagui';
import { dateToTimeOfDay, timeOfDayToDate } from '@duncit/datetime';

import { DateField } from '@/components/DateField';
import { useTranslation } from '@/hooks/useTranslation';
import type { WaSafetyValues } from './wa-safety.types';

const MIDNIGHT = '00:00';

interface Props {
  control: Control<WaSafetyValues>;
  name: 'send_from' | 'send_until';
  label: string;
  hint?: string;
}

/** An HH:mm value on the phone's own time picker. */
export function WaTimeField({ control, name, label, hint }: Readonly<Props>) {
  const { t } = useTranslation();
  const { field, fieldState } = useController({ control, name });
  return (
    <YStack gap="$1">
      <DateField
        label={label}
        value={field.value ? timeOfDayToDate(field.value, MIDNIGHT) : null}
        onChange={(next) => field.onChange(dateToTimeOfDay(next, field.value))}
        mode="time"
        placeholder={t('crmApp.common.dash')}
        error={fieldState.error?.message}
        testID={`wa-safety-${name}`}
      />
      {hint && !fieldState.error ? (
        <Text color="$muted" fontSize="$2">
          {hint}
        </Text>
      ) : null}
    </YStack>
  );
}
