import { useMemo } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Stack } from '@mui/material';
import { useDateFormat } from '@duncit/app-settings';
import { zonedToday } from '@duncit/utils';
import { useFloorCopy } from '../../../common/copy';
import { customPeriodDefaults, makeCustomPeriodSchema, type CustomPeriodValues, type PeriodDateField } from './custom-period.types';

interface Props {
  /** The form's id, so the dialog's Apply button can submit it. */
  id: string;
  /** The days already picked, as 'yyyy-MM-dd'. */
  from: string;
  to: string;
  DateField: PeriodDateField;
  onApply: (from: string, to: string) => void;
}

const DAYS = [
  { name: 'from', label: 'withdraw.statement.fromLabel' },
  { name: 'to', label: 'withdraw.statement.toLabel' },
] as const;

/**
 * Two days for a custom report period. The rules are the wallet statement's
 * (the same Zod schema the app uses): both days, the right way round, nothing
 * in the future and at most a year, each refused beside its box.
 */
export function CustomPeriodForm({ id, from, to, DateField, onApply }: Readonly<Props>) {
  const { t } = useFloorCopy();
  const fmt = useDateFormat({ timeZoneAware: true });
  const now = fmt.now();
  const schema = useMemo(() => makeCustomPeriodSchema(now, fmt.timeZone, t), [now, fmt.timeZone, t]);
  const { control, handleSubmit } = useForm<CustomPeriodValues>({ resolver: zodResolver(schema), defaultValues: customPeriodDefaults(from, to) });
  // The last pickable day is today in the business zone, as a local calendar date.
  const today = new Date(`${zonedToday(now, fmt.timeZone)}T00:00:00`);
  return (
    <Stack component="form" id={id} noValidate spacing={2} onSubmit={handleSubmit((values) => onApply(values.from, values.to))} sx={{ pt: 0.5 }}>
      {DAYS.map((day) => (
        <Controller
          key={day.name}
          control={control}
          name={day.name}
          render={({ field, fieldState }) => (
            <DateField
              label={t(day.label)}
              value={field.value}
              onChange={field.onChange}
              onBlur={field.onBlur}
              maxDate={today}
              required
              disabled={false}
              error={Boolean(fieldState.error)}
              helperText={fieldState.error?.message}
            />
          )}
        />
      ))}
    </Stack>
  );
}
