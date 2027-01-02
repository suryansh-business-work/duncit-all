import { Controller, type Control, type FieldValues, type Path } from 'react-hook-form';
import { DateTimePicker } from '@mui/x-date-pickers/DateTimePicker';
import { useDateFormat } from '@duncit/app-settings';

interface Props<T extends FieldValues> {
  control: Control<T>;
  name: Path<T>;
  label: string;
  testId: string;
  hint?: string;
}

/** A moment in the future (an end, a start), picked in the admin's date-time format. */
export default function UntilField<T extends FieldValues>({ control, name, label, testId, hint }: Readonly<Props<T>>) {
  const { dateTimeInputFormat } = useDateFormat({ timeZoneAware: true });
  return (
    <Controller
      control={control}
      name={name}
      render={({ field, fieldState }) => (
        <DateTimePicker
          label={label}
          value={field.value ?? null}
          onChange={(date) => field.onChange(date && !Number.isNaN(date.getTime()) ? date : null)}
          format={dateTimeInputFormat}
          disablePast
          slotProps={{
            textField: { size: 'small', error: Boolean(fieldState.error), helperText: fieldState.error?.message ?? hint, id: testId },
          }}
        />
      )}
    />
  );
}
