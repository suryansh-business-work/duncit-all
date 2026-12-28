import { DatePicker } from '@mui/x-date-pickers/DatePicker';
import { toIsoDay } from '@duncit/datetime';

// Slot prop types do not list `data-*` keys: spread in, they type-check and still reach the DOM.
const fieldTestId = { 'data-testid': 'date-field' };
const inputTestId = { 'data-testid': 'date-field-input' };

interface Props {
  label: string;
  value: string;
  onChange: (iso: string) => void;
  required?: boolean;
  fullWidth?: boolean;
  error?: boolean;
  helperText?: string;
  minDate?: Date | null;
  maxDate?: Date | null;
  disabled?: boolean;
  size?: 'small' | 'medium';
  onBlur?: () => void;
}

/**
 * Drop-in replacement for `<TextField type="date">` using MUI X DatePicker.
 * Emits a `YYYY-MM-DD` ISO date string.
 */
export default function DateField({
  label,
  value,
  onChange,
  required,
  fullWidth = true,
  error,
  helperText,
  minDate,
  maxDate,
  disabled,
  size,
  onBlur,
}: Readonly<Props>) {
  const dateValue = value ? new Date(value) : null;
  const valid = dateValue && !Number.isNaN(dateValue.getTime()) ? dateValue : null;

  return (
    <DatePicker
      label={label}
      value={valid}
      onChange={(day) => onChange(day && !Number.isNaN(day.getTime()) ? toIsoDay(day) : '')}
      minDate={minDate ?? undefined}
      maxDate={maxDate ?? undefined}
      disabled={disabled}
      slotProps={{
        textField: {
          fullWidth,
          required,
          error,
          helperText,
          size,
          onBlur,
          ...fieldTestId,
          slotProps: { htmlInput: { ...inputTestId } },
        },
      }}
    />
  );
}
