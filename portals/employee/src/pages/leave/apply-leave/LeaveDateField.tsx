import { Controller, type Control } from 'react-hook-form';
import { DatePicker } from '@mui/x-date-pickers/DatePicker';
import { dateOfDayKey, dayKeyOf } from '@duncit/utils';
import type { ApplyLeaveFormValues } from './apply-leave.types';

interface Props {
  control: Control<ApplyLeaveFormValues, unknown, ApplyLeaveFormValues>;
  name: 'start_date' | 'end_date';
  label: string;
  minDate: Date;
  maxDate: Date;
}

/** A picked day as the YYYY-MM-DD key the API stores; a half-typed or cleared date is '' (the schema then asks for one). */
const toDayKey = (date: Date | null) => (date && !Number.isNaN(date.getTime()) ? dayKeyOf(date) : '');

/** One leave day picker, in the admin's date format, bounded by the backdating limit and how far ahead leave may be asked. */
export default function LeaveDateField({ control, name, label, minDate, maxDate }: Readonly<Props>) {
  return (
    <Controller
      control={control}
      name={name}
      render={({ field, fieldState }) => (
        <DatePicker
          label={label}
          value={dateOfDayKey(field.value)}
          onChange={(date) => field.onChange(toDayKey(date))}
          minDate={minDate}
          maxDate={maxDate}
          slotProps={{
            textField: {
              fullWidth: true,
              required: true,
              onBlur: field.onBlur,
              error: !!fieldState.error,
              helperText: fieldState.error?.message ?? ' ',
            },
          }}
        />
      )}
    />
  );
}
