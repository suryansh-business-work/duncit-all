interface PickerProps {
  label: string;
  value: Date | null;
  onChange: (date: Date | null) => void;
  slotProps: { textField: { helperText: string; error: boolean } };
}

/** A date picker reduced to what a form sees of it: a moment, or one that is only half typed. */
export const pickerFactory = () => ({
  DateTimePicker: ({ label, value, onChange, slotProps }: Readonly<PickerProps>) => (
    <div>
      <button type="button" onClick={() => onChange(new Date('2027-01-02T03:04:00.000Z'))}>{`set ${label}`}</button>
      <button type="button" onClick={() => onChange(new Date('nonsense'))}>{`break ${label}`}</button>
      <span>{value && !Number.isNaN(value.getTime()) ? value.toISOString() : ''}</span>
      <span>{slotProps.textField.helperText}</span>
    </div>
  ),
});
