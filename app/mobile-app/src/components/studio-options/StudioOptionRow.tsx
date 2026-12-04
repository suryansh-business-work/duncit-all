import type { ComponentProps } from 'react';
import { MaterialIcons } from '@expo/vector-icons';
import { Text, XStack, YStack } from 'tamagui';
import { layout } from '@duncit/auth-tokens';
import { PRESS_STYLE } from '@duncit/buttons-native';

import { useThemeColors } from '@/hooks/useThemeColors';

type IconName = ComponentProps<typeof MaterialIcons>['name'];

interface Props {
  icon: IconName;
  title: string;
  hint: string;
  /** Set when the option opens the Partner app — said under the hint. */
  external?: string;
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
 * waits, then a chevron (or an open-in-new arrow when it leaves the app). The
 * ⓘ beside it is its own button, never inside the row's control, and opens the
 * option's longer explanation. mWeb twin: studio-options/StudioOptionRow.
 */
export function StudioOptionRow({
  icon,
  title,
  hint,
  external,
  count = 0,
  infoLabel,
  onInfo,
  onPress,
  testID,
}: Readonly<Props>) {
  const { color: ink, muted } = useThemeColors();
  return (
    <XStack alignItems="center" minHeight={layout.menuRowMinHeight}>
      <XStack
        testID={testID}
        role="button"
        aria-label={title}
        accessibilityHint={external ? `${hint}. ${external}` : hint}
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
        <YStack
          width={40}
          height={40}
          borderRadius={20}
          alignItems="center"
          justifyContent="center"
          backgroundColor="$soft"
        >
          <MaterialIcons name={icon} size={20} color={ink} />
        </YStack>
        <YStack flex={1} minWidth={0} gap={2}>
          <Text fontSize={15} fontWeight="600" color="$color" numberOfLines={1}>
            {title}
          </Text>
          <Text fontSize={13} color="$muted" numberOfLines={1}>
            {hint}
          </Text>
          {external ? (
            <Text testID={`${testID}-external`} fontSize={12} fontWeight="600" color="$accent">
              {external}
            </Text>
          ) : null}
        </YStack>
        {count > 0 ? (
          <YStack
            testID={`${testID}-count`}
            minWidth={22}
            height={22}
            paddingHorizontal={6}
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
        <MaterialIcons name={external ? 'open-in-new' : 'chevron-right'} size={20} color={muted} />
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
