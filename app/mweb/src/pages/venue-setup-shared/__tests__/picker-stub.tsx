/**
 * A deterministic stand-in for the MUI X Date and Time pickers: a plain input
 * whose text is read as a local date (`yyyy-MM-dd`) or a time of day (`HH:mm`),
 * so onChange fires with a real Date — or an Invalid Date, or null — without
 * the real pickers' sectioned fields and popups. It prints the text field's
 * helper text, where the forms put their validation messages.
 *
 *   vi.mock('@mui/x-date-pickers/TimePicker', async () => ({ TimePicker: (await import('…/picker-stub')).PickerStub }));
 */
interface StubProps {
  label: string;
  value: Date | null;
  onChange: (value: Date | null) => void;
  slotProps?: { textField?: { helperText?: string; 'data-testid'?: string } };
}

const pad = (n: number) => String(n).padStart(2, '0');

function shown(value: Date | null): string {
  if (!value || Number.isNaN(value.getTime())) return '';
  return `${value.getFullYear()}-${pad(value.getMonth() + 1)}-${pad(value.getDate())}T${pad(value.getHours())}:${pad(value.getMinutes())}`;
}

function read(text: string): Date | null {
  if (!text) return null;
  if (/^\d{2}:\d{2}$/.test(text)) return new Date(`2026-01-01T${text}:00`);
  if (/^\d{4}-\d{2}-\d{2}$/.test(text)) return new Date(`${text}T00:00:00`);
  return new Date(Number.NaN);
}

export function PickerStub({ label, value, onChange, slotProps }: Readonly<StubProps>) {
  const field = slotProps?.textField;
  return (
    <span>
      <input aria-label={label} data-testid={field?.['data-testid']} value={shown(value)} onChange={(e) => onChange(read(e.target.value))} />
      {field?.helperText?.trim() ? <span>{field.helperText}</span> : null}
    </span>
  );
}
