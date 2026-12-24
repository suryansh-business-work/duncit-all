import { format, isValid } from 'date-fns';

interface FakeDatePickerProps {
  label: string;
  value: Date | null;
  onChange: (date: Date | null) => void;
  slotProps?: { textField?: { helperText?: string; error?: boolean } };
}

/** A text box in place of the MUI X picker (which needs the localisation provider the console mounts): type a yyyy-MM-dd day, or clear it. */
export function FakeDatePicker({ label, value, onChange, slotProps }: Readonly<FakeDatePickerProps>) {
  return (
    <label>
      {label}
      <input
        aria-label={label}
        aria-invalid={slotProps?.textField?.error ? 'true' : undefined}
        defaultValue={value && isValid(value) ? format(value, 'yyyy-MM-dd') : ''}
        onChange={(event) => onChange(event.target.value === '' ? null : new Date(`${event.target.value}T12:00:00`))}
      />
      {slotProps?.textField?.helperText && <span role="note">{slotProps.textField.helperText}</span>}
    </label>
  );
}
