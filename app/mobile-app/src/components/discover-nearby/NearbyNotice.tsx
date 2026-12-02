import { MaterialIcons } from '@expo/vector-icons';
import { Text, XStack, YStack } from 'tamagui';

import { DuncitButton } from '@/components/DuncitButton';
import { useThemeColors } from '@/hooks/useThemeColors';
import { useTranslation } from '@/hooks/useTranslation';

/** A screen-filling problem the member can act on: what went wrong and a retry. mWeb twin: NearbyProblem. */
export function NearbyProblem({
  message,
  onRetry,
  testID,
}: Readonly<{ message: string; onRetry: () => void; testID: string }>) {
  const { t } = useTranslation();
  const { warning } = useThemeColors();
  return (
    <YStack
      flex={1}
      alignItems="center"
      justifyContent="center"
      gap={16}
      padding={24}
      testID={testID}
    >
      <XStack
        role="alert"
        gap={8}
        alignItems="center"
        padding={12}
        borderRadius={12}
        backgroundColor="$soft"
        maxWidth={420}
      >
        <MaterialIcons name="warning-amber" size={20} color={warning} />
        <Text flexShrink={1} fontSize={14} color="$color">
          {message}
        </Text>
      </XStack>
      <DuncitButton
        testID={`${testID}-retry`}
        label={t('discoverNearby.retry')}
        onPress={onRetry}
      />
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
