/**
 * A text-box stand-in for MUI X's DatePicker, for the leave form's suites.
 *
 * The pickers' own suites cover the calendar. A text box speaks the same
 * value / onChange / helper-text contract the form relies on: typing
 * `2026-12-10` picks that local day, typing nonsense hands the form an Invalid
 * Date, and clearing it hands null. It also shows the earliest day it was told
 * to allow, so the backdating limit can be asserted.
 *
 *     vi.mock('@mui/x-date-pickers/DatePicker', async () => ({
 *       DatePicker: (await import('<path>/__tests__/mocks/date-picker.mock')).TextDatePicker,
 *     }));
 */
interface Props {
  label: string;
  value: Date | null;
  onChange: (next: Date | null) => void;
  minDate?: Date;
  slotProps?: { textField?: { helperText?: string } };
}

export function TextDatePicker({ label, value, onChange, minDate, slotProps }: Readonly<Props>) {
  return (
    <label>
      {label}
      <input
        aria-label={label}
        data-min={minDate?.toDateString()}
        value={value ? value.toDateString() : ''}
        onChange={(event) => onChange(event.target.value ? new Date(`${event.target.value}T00:00:00`) : null)}
      />
      <span>{slotProps?.textField?.helperText}</span>
    </label>
  );
}
