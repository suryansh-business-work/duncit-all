import { Controller, type Control } from 'react-hook-form';
import { DatePicker } from '@mui/x-date-pickers/DatePicker';
import type { OfferFormValues } from './offer.types';

interface Props {
  control: Control<OfferFormValues>;
  name: 'starts_on' | 'ends_on';
  label: string;
  hint: string;
  disabled: boolean;
}

/** One end of the campaign's window, in the admin-configured date format. */
export default function OfferDateField({ control, name, label, hint, disabled }: Readonly<Props>) {
  return (
    <Controller
      control={control}
      name={name}
      render={({ field, fieldState }) => (
        <DatePicker
          label={label}
          value={field.value}
          onChange={(date) => field.onChange(date)}
          disabled={disabled}
          slotProps={{
            textField: {
              fullWidth: true,
              required: true,
              error: Boolean(fieldState.error),
              helperText: fieldState.error?.message ?? hint,
            },
          }}
        />
      )}
    />
  );
}
