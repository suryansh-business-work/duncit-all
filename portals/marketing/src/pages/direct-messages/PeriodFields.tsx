import { Controller, useWatch, type Control, type FieldValues, type Path } from 'react-hook-form';
import { Stack } from '@mui/material';
import { DatePicker } from '@mui/x-date-pickers/DatePicker';
import { RhfSelect } from '@duncit/forms';
import { useTranslation } from '@duncit/app-settings';
import { CHAT_PERIODS, PERIOD_LABEL } from './copy';
import type { PeriodValues } from './period';

interface Props<T extends FieldValues & PeriodValues> {
  control: Control<T>;
}

/** Which days: a named period, or the first and last day of a custom one. */
export default function PeriodFields<T extends FieldValues & PeriodValues>({ control }: Readonly<Props<T>>) {
  const { t } = useTranslation();
  const period = useWatch({ control, name: 'period' as Path<T> });
  const day = (name: 'from' | 'to', label: string) => (
    <Controller
      control={control}
      name={name as Path<T>}
      render={({ field, fieldState }) => (
        <DatePicker
          label={label}
          value={field.value}
          onChange={field.onChange}
          slotProps={{ textField: { fullWidth: true, error: !!fieldState.error, helperText: fieldState.error?.message ?? ' ' } }}
        />
      )}
    />
  );
  return (
    <>
      <RhfSelect
        control={control}
        name={'period' as Path<T>}
        label={t('marketing.chats.period')}
        options={CHAT_PERIODS.map((value) => ({ value, label: t(PERIOD_LABEL[value]) }))}
      />
      {period === 'CUSTOM' && (
        <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2}>
          {day('from', t('marketing.chats.from'))}
          {day('to', t('marketing.chats.to'))}
        </Stack>
      )}
    </>
  );
}
