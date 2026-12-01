import { Controller, type Control, type FieldValues, type Path } from 'react-hook-form';
import { TimePicker } from '@mui/x-date-pickers/TimePicker';
import { dateToTimeOfDay, timeOfDayToDate } from '@duncit/app-settings';

interface Props<T extends FieldValues> {
  control: Control<T>;
  name: Path<T>;
  label: string;
  disabled: boolean;
}

/** A time of day, kept as HH:mm whatever the admin's clock shows. */
export default function TimeOfDayField<T extends FieldValues>({ control, name, label, disabled }: Readonly<Props<T>>) {
  return (
    <Controller
      control={control}
      name={name}
      render={({ field, fieldState }) => (
        <TimePicker
          label={label}
          disabled={disabled}
          value={timeOfDayToDate(field.value, '00:00')}
          onChange={(time) => field.onChange(dateToTimeOfDay(time, ''))}
          slotProps={{ textField: { fullWidth: true, required: true, error: Boolean(fieldState.error), helperText: fieldState.error?.message ?? ' ' } }}
        />
      )}
    />
  );
}
