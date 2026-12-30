import { Text, XStack } from 'tamagui';
import { PRESS_STYLE } from '@duncit/buttons-native';
import { radii } from '@duncit/auth-tokens';

interface Props {
  /** Who this step is for: the address, or the address and the provider. */
  value: string;
  changeLabel: string;
  onChange: () => void;
}

/** The answer already given, with the way back to change it. */
export function AuthChip({ value, changeLabel, onChange }: Readonly<Props>) {
  return (
    <XStack
      testID="auth-chip"
      alignItems="center"
      gap={12}
      paddingHorizontal={16}
      minHeight={48}
      borderRadius={radii.pill}
      backgroundColor="$soft"
    >
      <Text flex={1} fontSize={14} fontWeight="700" color="$color" numberOfLines={1}>
        {value}
      </Text>
      <Text
        testID="auth-chip-change"
        role="button"
        tabIndex={0}
        onPress={onChange}
        pressStyle={PRESS_STYLE.inline}
        paddingVertical={12}
        fontSize={13}
        fontWeight="700"
        color="$accent"
      >
        {changeLabel}
      </Text>
    </XStack>
  );
}
