import { MaterialIcons } from '@expo/vector-icons';
import { Input, XStack } from 'tamagui';

import { useThemeColors } from '@/hooks/useThemeColors';

interface Props {
  value: string;
  onChange: (value: string) => void;
  /** The Partner table's own search placeholder — also the box's accessible name. */
  label: string;
  testID: string;
}

/** The search box above a Brand Studio list — the Partner table's toolbar search. */
export function DeskSearch({ value, onChange, label, testID }: Readonly<Props>) {
  const { muted } = useThemeColors();
  return (
    <XStack
      alignItems="center"
      gap={8}
      borderWidth={1}
      borderColor="$inputBorder"
      borderRadius={12}
      paddingHorizontal={12}
    >
      <MaterialIcons name="search" size={18} color={muted} />
      <Input
        testID={testID}
        flex={1}
        borderWidth={0}
        backgroundColor="transparent"
        value={value}
        onChangeText={onChange}
        placeholder={label}
        placeholderTextColor="$muted"
        aria-label={label}
        autoCapitalize="none"
        returnKeyType="search"
      />
    </XStack>
  );
}
