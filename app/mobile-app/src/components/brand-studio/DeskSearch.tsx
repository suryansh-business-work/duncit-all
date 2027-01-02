import { XStack } from 'tamagui';

import { SearchPill } from '@/components/pod-list/SearchPill';

interface Props {
  value: string;
  onChange: (value: string) => void;
  /** The Partner table's own search placeholder — also the box's accessible name. */
  label: string;
  testID: string;
}

/** The search pill above a Brand Studio list. mWeb twin: brand-studio-shared/DeskSearch. */
export function DeskSearch({ value, onChange, label, testID }: Readonly<Props>) {
  return (
    <XStack>
      <SearchPill
        testID={testID}
        ariaLabel={label}
        placeholder={label}
        value={value}
        onChangeText={onChange}
      />
    </XStack>
  );
}
