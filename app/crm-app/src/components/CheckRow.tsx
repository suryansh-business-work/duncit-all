import { MaterialIcons } from '@expo/vector-icons';
import { Text, XStack, useTheme } from 'tamagui';

import { MOBILE } from '@/constants/design';
import { haptics } from '@/services/haptics';

interface Props {
  checked: boolean;
  onChange: (checked: boolean) => void;
  label: string;
  testID: string;
}

/** A tick box with its sentence; the whole row is the target. */
export function CheckRow({ checked, onChange, label, testID }: Readonly<Props>) {
  const theme = useTheme();
  return (
    <XStack
      accessible
      role="checkbox"
      aria-checked={checked}
      aria-label={label}
      onPress={() => {
        haptics.tap();
        onChange(!checked);
      }}
      minHeight={MOBILE.touch}
      alignItems="center"
      gap="$3"
      testID={testID}
    >
      <MaterialIcons
        name={checked ? 'check-box' : 'check-box-outline-blank'}
        size={MOBILE.icon}
        color={checked ? theme.primary?.val : theme.muted?.val}
      />
      <Text flex={1}>{label}</Text>
    </XStack>
  );
}
