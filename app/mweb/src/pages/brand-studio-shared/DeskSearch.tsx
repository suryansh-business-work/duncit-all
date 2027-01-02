import SearchPillField from '../pod-list/SearchPillField';

interface Props {
  value: string;
  onChange: (value: string) => void;
  /** The Partner table's own search placeholder — also the box's accessible name. */
  label: string;
  testId: string;
}

/** The search pill above a Brand Studio list. Native twin: brand-studio/DeskSearch. */
export default function DeskSearch({ value, onChange, label, testId }: Readonly<Props>) {
  return (
    <SearchPillField
      value={value}
      onChange={onChange}
      placeholder={label}
      ariaLabel={label}
      enterKeyHint="search"
      inputTestId={testId}
    />
  );
}
