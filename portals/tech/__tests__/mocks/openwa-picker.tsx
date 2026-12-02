interface PickerProps {
  label: string;
  value: Date | null;
  onChange: (date: Date | null) => void;
  slotProps: { textField: { helperText?: string; error: boolean } };
}

/**
 * The OpenWA filters' date picker reduced to what the form sees of it: a moment, an earlier moment, a
 * half-typed one, or none. The real picker is covered by MUI X.
 */
export const openWaPickerFactory = () => ({
  DateTimePicker: ({ label, value, onChange, slotProps }: Readonly<PickerProps>) => (
    <div data-testid={`picker ${label}`} data-error={String(slotProps.textField.error)}>
      <button type="button" onClick={() => onChange(new Date('2027-01-02T03:04:00.000Z'))}>{`set ${label}`}</button>
      <button type="button" onClick={() => onChange(new Date('2027-01-01T00:00:00.000Z'))}>{`early ${label}`}</button>
      <button type="button" onClick={() => onChange(new Date('nonsense'))}>{`break ${label}`}</button>
      <button type="button" onClick={() => onChange(null)}>{`clear ${label}`}</button>
      <span>{value && !Number.isNaN(value.getTime()) ? value.toISOString() : 'empty'}</span>
      <span>{slotProps.textField.helperText}</span>
    </div>
  ),
});
