import type { ComponentProps } from 'react';
import { MaterialIcons } from '@expo/vector-icons';
import { Text, XStack, YStack } from 'tamagui';
import { SOFT_ALPHA, withAlpha } from '@duncit/buttons-native';

import { DuncitButton } from '@/components/DuncitButton';
import { useThemeColors } from '@/hooks/useThemeColors';
import { useTranslation } from '@/hooks/useTranslation';

interface ProblemProps {
  title: string;
  message: string;
  /** What the mark shows: a warning by default; `schedule` for a feature still on its way. */
  icon?: ComponentProps<typeof MaterialIcons>['name'];
  /** `info` for something that is not the member's problem to fix (a feature not live yet). */
  tone?: 'warning' | 'info';
  /** Left out when trying again cannot help. */
  onRetry?: () => void;
  testID: string;
}

/**
 * A screen-filling problem, as one centred card: a tinted mark, what happened,
 * what to do, and a retry when one can help. mWeb twin: NearbyProblem.
 */
export function NearbyProblem({
  title,
  message,
  icon = 'warning-amber',
  tone = 'warning',
  onRetry,
  testID,
}: Readonly<ProblemProps>) {
  const { t } = useTranslation();
  const colors = useThemeColors();
  const mark = colors[tone];
  return (
    <YStack flex={1} alignItems="center" justifyContent="center" padding={24} testID={testID}>
      <YStack
        role="alert"
        alignItems="center"
        gap={12}
        width="100%"
        maxWidth={420}
        padding={24}
        borderRadius={20}
        borderWidth={1}
        borderColor="$cardBorder"
        backgroundColor="$surface"
      >
        <YStack
          aria-hidden
          width={56}
          height={56}
          borderRadius={28}
          alignItems="center"
          justifyContent="center"
          backgroundColor={withAlpha(mark, SOFT_ALPHA)}
        >
          <MaterialIcons name={icon} size={28} color={mark} />
        </YStack>
        <Text role="heading" fontSize={17} fontWeight="700" color="$color" textAlign="center">
          {title}
        </Text>
        <Text fontSize={14} color="$muted" textAlign="center">
          {message}
        </Text>
        {onRetry ? (
          <XStack paddingTop={4}>
            <DuncitButton
              testID={`${testID}-retry`}
              label={t('discoverNearby.retry')}
              onPress={onRetry}
            />
          </XStack>
        ) : null}
      </YStack>
    </YStack>
  );
}

/** A note floating over the map (city fallback, nothing in range) — the map stays usable under it. */
export function NearbyBanner({ message, testID }: Readonly<{ message: string; testID: string }>) {
  const { info } = useThemeColors();
  return (
    <XStack
      testID={testID}
      role="status"
      position="absolute"
      left={12}
      right={12}
      bottom={12}
      gap={8}
      alignItems="center"
      padding={12}
      borderRadius={12}
      backgroundColor="$surface"
      borderWidth={1}
      borderColor="$cardBorder"
    >
      <MaterialIcons name="info-outline" size={20} color={info} />
      <Text flexShrink={1} fontSize={14} color="$color">
        {message}
      </Text>
    </XStack>
  );
}
