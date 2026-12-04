import { Controller, type Control, type Path } from 'react-hook-form';
import { DatePicker } from '@mui/x-date-pickers/DatePicker';
import { format, isValid, parseISO } from 'date-fns';
import { useDateFormat } from '@duncit/app-settings';
import type { DeleteScopeValues } from './delete-scope.types';

interface Props {
  control: Control<DeleteScopeValues>;
  name: Extract<Path<DeleteScopeValues>, 'date' | 'from' | 'to'>;
  label: string;
}

/** One calendar day, kept in the form as `yyyy-MM-dd` — the day the server reads in the chosen time zone. */
export default function DayField({ control, name, label }: Readonly<Props>) {
  const { dateInputFormat } = useDateFormat({ timeZoneAware: true });
  return (
    <Controller
      control={control}
      name={name}
      render={({ field, fieldState }) => (
        <DatePicker
          label={label}
          value={field.value ? parseISO(field.value) : null}
          onChange={(date) => field.onChange(date && isValid(date) ? format(date, 'yyyy-MM-dd') : '')}
          format={dateInputFormat}
          disableFuture
          slotProps={{
            textField: {
              size: 'small',
              required: true,
              error: Boolean(fieldState.error),
              helperText: fieldState.error?.message,
              id: `clickstream-delete-${name}`,
            },
          }}
        />
      )}
    />
  );
}
