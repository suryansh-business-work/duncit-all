import { DatePicker } from '@mui/x-date-pickers/DatePicker';
import { isValid } from 'date-fns';
import { Controller, useFormContext, type FieldValues } from 'react-hook-form';
import { dateOfMonthKey, monthKeyOf } from '@duncit/utils';

interface Props {
  name: string;
  label: string;
  testId: string;
}

/**
 * A `YYYY-MM` month picked through an MUI X picker showing only years and
 * months. The value stays the month KEY the API takes; the picker draws the
 * month in the console's locale, so nothing here names a format.
 */
export default function MonthField({ name, label, testId }: Readonly<Props>) {
  const testIdProps = testId ? { 'data-testid': testId } : undefined;
  const { control } = useFormContext<FieldValues>();
  return (
    <Controller
      control={control}
      name={name}
      render={({ field, fieldState }) => (
        <DatePicker
          label={label}
          views={['year', 'month']}
          openTo="month"
          value={dateOfMonthKey(field.value)}
          onChange={(next) => field.onChange(next && isValid(next) ? monthKeyOf(next) : '')}
          slotProps={{
            textField: {
              fullWidth: true,
              required: true,
              error: !!fieldState.error,
              helperText: fieldState.error?.message ?? ' ',
              onBlur: field.onBlur,
              inputRef: field.ref,
              slotProps: { htmlInput: testIdProps },
            },
          }}
        />
      )}
    />
  );
}
