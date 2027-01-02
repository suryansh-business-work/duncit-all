import type { ComponentProps, ReactNode } from 'react';
import { MaterialIcons } from '@expo/vector-icons';
import { Text, XStack, YStack } from 'tamagui';
import { PRESS_STYLE } from '@duncit/buttons-native';

import { useThemeColors } from '@/hooks/useThemeColors';

export type SettingsIcon = ComponentProps<typeof MaterialIcons>['name'];

interface Props {
  testID: string;
  icon: SettingsIcon;
  title: string;
  subtitle?: string;
  /** Makes the whole row a button, with a chevron unless `right` says otherwise. */
  onPress?: () => void;
  /** What sits at the row's end: a switch, a chip, a value. */
  right?: ReactNode;
  /** `right` already says how the row ends, so no chevron follows it. */
  noChevron?: boolean;
  tone?: 'accent' | 'danger';
}

/** One row of Profile Settings: icon, words, and what it leads to. A row with
 * its own control (a switch) takes no `onPress`. mWeb twin: account-page/SettingsRow. */
export function SettingsRow({
  testID,
  icon,
  title,
  subtitle,
  onPress,
  right,
  tone = 'accent',
  noChevron = false,
}: Readonly<Props>) {
  const { accent, danger, muted } = useThemeColors();
  const press = onPress
    ? {
        role: 'button' as const,
        'aria-label': subtitle ? `${title}, ${subtitle}` : title,
        tabIndex: 0 as const,
        onPress,
        pressStyle: PRESS_STYLE.row,
      }
    : {};

  return (
    <XStack
      testID={testID}
      alignItems="center"
      gap={16}
      minHeight={64}
      paddingHorizontal={16}
      paddingVertical={10}
      {...press}
    >
      <MaterialIcons name={icon} size={24} color={tone === 'danger' ? danger : accent} />
      <YStack flex={1}>
        <Text fontSize={15} fontWeight="600" color={tone === 'danger' ? '$danger' : '$color'}>
          {title}
        </Text>
        {subtitle ? (
          <Text fontSize={13} color="$muted">
            {subtitle}
          </Text>
        ) : null}
      </YStack>
      {right}
      {onPress && tone === 'accent' && !noChevron ? (
        <MaterialIcons name="chevron-right" size={22} color={muted} />
      ) : null}
    </XStack>
  );
}
