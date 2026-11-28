import type { ReactNode } from 'react';

interface PickerStubProps {
  label: string;
  value: Date | null;
  onChange: (next: Date | null) => void;
  slotProps?: { textField?: { helperText?: ReactNode } };
}

/** "2026-12" or "2026-12-10" as the local Date a picker would hand over; anything unreadable as an Invalid Date; empty as null. */
const pickedDate = (text: string): Date | null => {
  if (!text) return null;
  const [year, month, day] = text.split('-').map(Number);
  return new Date(year, (month || 1) - 1, day || 1);
};

/**
 * Stands in for MUI X's DatePicker in the HR form specs: its sectioned field
 * is the pickers' own concern. A text box keeps the contract the HR fields
 * rely on — the Date (or null) handed to onChange, and the helper text under
 * it, which is where a field's validation message shows.
 *
 *     vi.mock('@mui/x-date-pickers/DatePicker', async () => ({
 *       DatePicker: (await import('<path>/__tests__/mocks/picker-stub')).PickerStub,
 *     }));
 */
export function PickerStub({ label, value, onChange, slotProps }: Readonly<PickerStubProps>) {
  return (
    <div>
      <input aria-label={label} onChange={(event) => onChange(pickedDate(event.target.value))} />
      <output aria-label={`${label} value`}>{value ? value.toDateString() : ''}</output>
      <p>{slotProps?.textField?.helperText}</p>
    </div>
  );
}
