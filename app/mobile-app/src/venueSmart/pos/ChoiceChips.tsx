import { Text, XStack } from 'tamagui';
import { PRESS_STYLE } from '@duncit/buttons-native';

export interface Choice<V extends string> {
  value: V;
  label: string;
}

interface Props<V extends string> {
  choices: readonly Choice<V>[];
  /** The picked values: one for a single choice, any for `multiple`. */
  picked: readonly V[];
  onPick: (value: V) => void;
  /** What the group is about, for a screen reader. */
  label: string;
  testID: string;
  multiple?: boolean;
}

/** Big tappable chips: pick one (radio) or several (checkbox). */
export function ChoiceChips<V extends string>({
  choices,
  picked,
  onPick,
  label,
  testID,
  multiple = false,
}: Readonly<Props<V>>) {
  return (
    <XStack
      testID={testID}
      role={multiple ? 'group' : 'radiogroup'}
      aria-label={label}
      flexWrap="wrap"
      gap={8}
    >
      {choices.map((choice) => {
        const on = picked.includes(choice.value);
        return (
          <XStack
            key={choice.value}
            testID={`${testID}-${choice.value}`}
            role={multiple ? 'checkbox' : 'radio'}
            aria-checked={on}
            aria-label={choice.label}
            tabIndex={0}
            onPress={() => onPick(choice.value)}
            pressStyle={PRESS_STYLE.control}
            minHeight={48}
            paddingHorizontal={18}
            alignItems="center"
            borderRadius={999}
            borderWidth={1}
            borderColor={on ? '$primary' : '$cardBorder'}
            backgroundColor={on ? '$primary' : '$soft'}
          >
            <Text fontSize={15} fontWeight="600" color={on ? '$onPrimary' : '$color'}>
              {choice.label}
            </Text>
          </XStack>
        );
      })}
    </XStack>
  );
}
