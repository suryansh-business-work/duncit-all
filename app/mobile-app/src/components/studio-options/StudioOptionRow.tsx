import type { ComponentProps } from 'react';
import { MaterialIcons } from '@expo/vector-icons';
import { Text, XStack, YStack } from 'tamagui';
import { layout } from '@duncit/auth-tokens';
import { PRESS_STYLE } from '@duncit/buttons-native';

import { useThemeColors } from '@/hooks/useThemeColors';
import { IconDisc } from '@/studio/components/IconDisc';

type IconName = ComponentProps<typeof MaterialIcons>['name'];

interface Props {
  icon: IconName;
  title: string;
  hint: string;
  /** Work waiting behind the option — the red count. */
  count?: number;
  /** The ⓘ button's accessible name; with `onInfo`, the row gets one. */
  infoLabel?: string;
  onInfo?: () => void;
  onPress: () => void;
  testID: string;
}

/**
 * One Studio row: icon disc, title, its one-line hint, a red count when work
 * waits, then a chevron. The ⓘ beside it is its own button, never inside the
 * row's control, and opens the option's longer explanation. mWeb twin: studio-options/StudioOptionRow.
 */
export function StudioOptionRow({
  icon,
  title,
  hint,
  count = 0,
  infoLabel,
  onInfo,
  onPress,
  testID,
}: Readonly<Props>) {
  const { muted } = useThemeColors();
  return (
    <XStack alignItems="center" minHeight={layout.menuRowMinHeight}>
      <XStack
        testID={testID}
        role="button"
        aria-label={title}
        accessibilityHint={hint}
        tabIndex={0}
        onPress={onPress}
        pressStyle={PRESS_STYLE.row}
        flex={1}
        minWidth={0}
        alignItems="center"
        gap={12}
        paddingLeft={16}
        paddingRight={onInfo ? 4 : 16}
        paddingVertical={12}
      >
        <IconDisc name={icon} />
        <YStack flex={1} minWidth={0} gap={2}>
          <Text fontSize={15} fontWeight="600" color="$color" numberOfLines={2}>
            {title}
          </Text>
          <Text fontSize={13} color="$muted" numberOfLines={2}>
            {hint}
          </Text>
        </YStack>
        {count > 0 ? (
          <YStack
            testID={`${testID}-count`}
            minWidth={22}
            height={22}
            paddingHorizontal={8}
            borderRadius={11}
            alignItems="center"
            justifyContent="center"
            backgroundColor="$danger"
          >
            <Text fontSize={12} fontWeight="700" color="$onPrimary">
              {count > 99 ? '99+' : String(count)}
            </Text>
          </YStack>
        ) : null}
        <MaterialIcons name="chevron-right" size={20} color={muted} />
      </XStack>
      {onInfo ? (
        <XStack
          testID={`${testID}-info`}
          role="button"
          aria-label={infoLabel}
          tabIndex={0}
          onPress={onInfo}
          pressStyle={PRESS_STYLE.row}
          width={48}
          height={48}
          alignItems="center"
          justifyContent="center"
        >
          <MaterialIcons name="info-outline" size={20} color={muted} />
        </XStack>
      ) : null}
    </XStack>
  );
}
