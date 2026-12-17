import type { ComponentProps } from 'react';
import { MaterialIcons } from '@expo/vector-icons';
import { Text, XStack, YStack } from 'tamagui';
import { PRESS_STYLE } from '@duncit/buttons-native';

import { useThemeColors } from '@/hooks/useThemeColors';

export interface ChoiceRowOption<T extends string> {
  value: T;
  label: string;
  /** One plain line on what picking it means. */
  hint: string;
  icon: ComponentProps<typeof MaterialIcons>['name'];
}

interface Props<T extends string> {
  /** Read as the group's name; also shown above the rows. */
  label: string;
  options: readonly ChoiceRowOption<T>[];
  value: T | null;
  onChange: (value: T) => void;
  testID: string;
}

/**
 * One-of-many as big rows — an icon, a name and one line on what it means —
 * for the few choices a Venue Smart step asks (a device's job, a camera's
 * kind, what it watches). Big enough to hit without looking twice.
 */
export function ChoiceRows<T extends string>({
  label,
  options,
  value,
  onChange,
  testID,
}: Readonly<Props<T>>) {
  const { accent, muted } = useThemeColors();
  return (
    <YStack gap={8}>
      <Text fontSize={15} fontWeight="600" color="$color">
        {label}
      </Text>
      <YStack role="radiogroup" aria-label={label} gap={8} testID={testID}>
        {options.map((option) => {
          const selected = option.value === value;
          return (
            <XStack
              key={option.value}
              testID={`${testID}-${option.value}`}
              role="radio"
              aria-label={`${option.label}. ${option.hint}`}
              aria-checked={selected}
              tabIndex={0}
              onPress={() => onChange(option.value)}
              pressStyle={PRESS_STYLE.row}
              alignItems="center"
              gap={12}
              minHeight={56}
              padding={12}
              borderRadius={16}
              borderWidth={selected ? 2 : 1}
              borderColor={selected ? '$primary' : '$cardBorder'}
              backgroundColor={selected ? '$primarySoft' : '$surface'}
            >
              <MaterialIcons name={option.icon} size={24} color={accent} />
              <YStack flex={1} gap={2}>
                <Text fontSize={15} fontWeight="600" color="$color">
                  {option.label}
                </Text>
                <Text fontSize={13} color="$muted">
                  {option.hint}
                </Text>
              </YStack>
              <MaterialIcons
                name={selected ? 'radio-button-checked' : 'radio-button-unchecked'}
                size={22}
                color={selected ? accent : muted}
              />
            </XStack>
          );
        })}
      </YStack>
    </YStack>
  );
}
