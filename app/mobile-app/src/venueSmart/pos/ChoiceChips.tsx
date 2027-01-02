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
  /** One equal-width strip with a white pill on the picked one, for a short run of periods. */
  segmented?: boolean;
}

/** A chip's colours: filled with the theme colour when picked. */
const chipLook = (on: boolean) =>
  on
    ? ({ border: '$primary', fill: '$primary', text: '$onPrimary' } as const)
    : ({ border: '$cardBorder', fill: '$soft', text: '$color' } as const);

/** A segment's colours: a white pill on the strip when picked. */
const segmentLook = (on: boolean) =>
  ({ border: 'transparent', fill: on ? '$surface' : 'transparent', text: '$color' }) as const;

/** Big tappable chips: pick one (radio) or several (checkbox). */
export function ChoiceChips<V extends string>({
  choices,
  picked,
  onPick,
  label,
  testID,
  multiple = false,
  segmented = false,
}: Readonly<Props<V>>) {
  return (
    <XStack
      testID={testID}
      role={multiple ? 'group' : 'radiogroup'}
      aria-label={label}
      flexWrap={segmented ? 'nowrap' : 'wrap'}
      gap={segmented ? 4 : 8}
      padding={segmented ? 4 : 0}
      borderRadius={999}
      backgroundColor={segmented ? '$soft' : 'transparent'}
    >
      {choices.map((choice) => {
        const on = picked.includes(choice.value);
        const look = segmented ? segmentLook(on) : chipLook(on);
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
            flex={segmented ? 1 : undefined}
            paddingHorizontal={segmented ? 8 : 18}
            alignItems="center"
            justifyContent="center"
            borderRadius={999}
            borderWidth={1}
            borderColor={look.border}
            backgroundColor={look.fill}
          >
            <Text fontSize={15} fontWeight="600" color={look.text}>
              {choice.label}
            </Text>
          </XStack>
        );
      })}
    </XStack>
  );
}
