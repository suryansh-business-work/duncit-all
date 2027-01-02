import type { ReactNode } from 'react';
import { Text, XStack, YStack } from 'tamagui';
import { PRESS_STYLE } from '@duncit/buttons-native';

interface Props {
  testID: string;
  /** What pressing the row does, as a screen reader says it. */
  label: string;
  onPress: () => void;
  /** The disc the row opens with. */
  leading: ReactNode;
  title: string;
  subtitle: string;
  /** Where it stands, in a soft pill at the end. */
  badge: string;
  /** Switched off: drawn faded. */
  dimmed: boolean;
  /** The first row of its card has no rule above it. */
  first: boolean;
}

/** One till or person in the grouped card of POS settings. */
export function SettingsRow({
  testID,
  label,
  onPress,
  leading,
  title,
  subtitle,
  badge,
  dimmed,
  first,
}: Readonly<Props>) {
  return (
    <XStack
      testID={testID}
      role="button"
      aria-label={label}
      tabIndex={0}
      onPress={onPress}
      pressStyle={PRESS_STYLE.row}
      alignItems="center"
      gap={12}
      padding={16}
      borderTopWidth={first ? 0 : 1}
      borderColor="$borderColor"
      opacity={dimmed ? 0.6 : 1}
    >
      {leading}
      <YStack flex={1}>
        <Text fontSize={16} fontWeight="700" color="$color">
          {title}
        </Text>
        {subtitle ? (
          <Text fontSize={13} color="$muted">
            {subtitle}
          </Text>
        ) : null}
      </YStack>
      <XStack paddingHorizontal={8} paddingVertical={4} borderRadius={999} backgroundColor="$soft">
        <Text fontSize={12} fontWeight="600" color="$color">
          {badge}
        </Text>
      </XStack>
    </XStack>
  );
}
