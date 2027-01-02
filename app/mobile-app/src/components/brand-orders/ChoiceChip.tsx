import { Text, XStack } from 'tamagui';
import { PRESS_STYLE } from '@duncit/buttons-native';

interface Props {
  label: string;
  active: boolean;
  onPress: () => void;
  testID: string;
  /** The Brand Studio lists' look: the picked chip solid primary, the rest on
   * the soft fill with no outline. */
  solid?: boolean;
}

/** One pressable choice in a row of them (a status filter, a brand picker) —
 * the picked one filled. The native twin of mWeb's clickable `<Chip>`. */
export function ChoiceChip({ label, active, onPress, testID, solid = false }: Readonly<Props>) {
  const picked = solid
    ? ({ fill: '$primary', text: '$onPrimary' } as const)
    : ({ fill: '$primarySoft', text: '$accent' } as const);
  const rest = solid
    ? ({ fill: '$soft', border: '$soft' } as const)
    : ({ fill: '$background', border: '$borderColor' } as const);
  return (
    <XStack
      testID={testID}
      role="button"
      aria-label={label}
      aria-pressed={active}
      accessibilityState={{ selected: active }}
      tabIndex={0}
      onPress={onPress}
      pressStyle={PRESS_STYLE.control}
      borderRadius={999}
      borderWidth={1}
      borderColor={active ? '$primary' : rest.border}
      backgroundColor={active ? picked.fill : rest.fill}
      paddingHorizontal={12}
      minHeight={36}
      alignItems="center"
    >
      <Text fontSize={13} fontWeight="600" color={active ? picked.text : '$color'}>
        {label}
      </Text>
    </XStack>
  );
}
