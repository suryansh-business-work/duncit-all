import { Input } from 'tamagui';

interface Props {
  testID: string;
  label: string;
  placeholder?: string;
  value: string;
  onChange: (text: string) => void;
  maxLength?: number;
}

/** A round search field, the same on the menu and the bills. */
export function SearchBox({
  testID,
  label,
  placeholder = label,
  value,
  onChange,
  maxLength,
}: Readonly<Props>) {
  return (
    <Input
      testID={testID}
      aria-label={label}
      placeholder={placeholder}
      placeholderTextColor="$muted"
      value={value}
      onChangeText={onChange}
      maxLength={maxLength}
      minHeight={48}
      borderRadius={999}
      paddingHorizontal={18}
      backgroundColor="$surface"
      borderColor="$cardBorder"
      color="$color"
    />
  );
}
