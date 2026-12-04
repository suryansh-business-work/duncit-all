import { Controller, type Control, type FieldPathByValue, type FieldValues } from 'react-hook-form';
import { format, isValid, parse } from 'date-fns';
import { TimePicker } from '@mui/x-date-pickers/TimePicker';

/** The wire format of a time of day (`operating_hours.open|close`), not a display format. */
const CLOCK = 'HH:mm';

/** The picker's test id, spread into its text field (MUI X types no data-* props there). */
const testIdProps = (id: string): { 'data-testid': string } => ({ 'data-testid': id });

interface Props<T extends FieldValues> {
  control: Control<T>;
  /** A field holding an 'HH:mm' string. */
  name: FieldPathByValue<T, string>;
  label: string;
  testId: string;
}

/**
 * An 'HH:mm' form value on the MUI X time picker, shown in the admin's clock
 * format (the app's LocalizationProvider). A cleared or half-typed time is ''
 * so the form's schema says what is missing. The venue's opening hours on mWeb
 * and the Partner app.
 */
export default function TimeOfDayField<T extends FieldValues>({ control, name, label, testId }: Readonly<Props<T>>) {
  return (
    <Controller
      control={control}
      name={name}
      render={({ field, fieldState }) => (
        <TimePicker
          label={label}
          value={parse(String(field.value), CLOCK, new Date())}
          onChange={(next) => field.onChange(next && isValid(next) ? format(next, CLOCK) : '')}
          slotProps={{
            textField: {
              size: 'small',
              fullWidth: true,
              error: !!fieldState.error,
              helperText: fieldState.error?.message ?? ' ',
              ...testIdProps(testId),
            },
          }}
        />
      )}
    />
  );
}
