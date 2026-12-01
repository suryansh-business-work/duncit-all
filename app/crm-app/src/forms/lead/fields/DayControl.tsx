import { startOfDay } from 'date-fns';
import { useController } from 'react-hook-form';
import { YStack } from 'tamagui';

import { DateField } from '@/components/DateField';
import { DuncitButton } from '@/components/DuncitButton';
import { useTranslation } from '@/hooks/useTranslation';
import { fieldTestId, textOf, type LeadFieldProps } from './fieldProps';

interface Props extends Pick<LeadFieldProps<'date' | 'followUp'>, 'control' | 'field'> {
  /** Shown while no day is set. */
  placeholder?: string;
}

/** Any day, or none; the start of the day is what is stored, as the portal's date field stores it. */
export function DayControl({ control, field, placeholder }: Readonly<Props>) {
  const { t } = useTranslation();
  const { field: bound, fieldState } = useController({ control, name: field.name as never });
  const stored = textOf(bound.value);
  const label = t(field.labelKey);
  const testID = fieldTestId(field.name);
  return (
    <YStack gap="$1">
      <DateField
        label={label}
        value={stored ? new Date(stored) : null}
        onChange={(day) => bound.onChange(day ? startOfDay(day).toISOString() : null)}
        placeholder={placeholder ?? t('crmApp.editor.notSet')}
        error={fieldState.error?.message}
        testID={testID}
      />
      {stored ? (
        <DuncitButton
          label={t('crmApp.editor.clearFollowUp')}
          accessibilityLabel={t('crmApp.editor.clearDate', { vars: { field: label } })}
          onPress={() => bound.onChange(null)}
          variant="ghost"
          size="sm"
          testID={`${testID}-clear`}
        />
      ) : null}
    </YStack>
  );
}
