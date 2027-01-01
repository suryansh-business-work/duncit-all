import { Text, XStack, YStack } from 'tamagui';
import { isLineIcon } from '@duncit/utils';

import { AppImage } from '@/components/AppImage';
import { DateBlock } from '@/components/ui-standard';
import { useThemeColors } from '@/hooks/useThemeColors';
import type { PodCardText } from '@/utils/pod-card-text';

interface ImagePillProps {
  label: string;
  /** The category's own icon, in front of its name. */
  icon?: string | null;
  maxWidth: number;
}

/** A small surface pill at a photo's top-left — the category. */
export function ImagePill({ label, icon, maxWidth }: Readonly<ImagePillProps>) {
  const picture = icon?.startsWith('http') ? icon : null;
  const { accent } = useThemeColors();
  return (
    <XStack
      position="absolute"
      top={8}
      left={8}
      maxWidth={maxWidth}
      alignItems="center"
      height={32}
      gap={4}
      paddingHorizontal={12}
      borderRadius={999}
      backgroundColor="$surface"
    >
      {picture ? (
        <AppImage
          source={{ uri: picture }}
          style={{ width: 20, height: 20 }}
          tintColor={isLineIcon(picture) ? accent : undefined}
        />
      ) : null}
      <Text fontSize={12} fontWeight="600" color="$color" numberOfLines={1} flexShrink={1}>
        {label}
      </Text>
    </XStack>
  );
}

interface PodCardInfoProps {
  title: string;
  text: PodCardText;
  /** Stable per-pod prefix for the test ids (e.g. `pod-card-${pod.pod_id}`). */
  testIDPrefix: string;
}

/** The ticket's stub: the date block beside the title and the time and place,
 * then the price with who is coming at the right. mWeb twin:
 * home-page/PodCardInfo. */
export function PodCardInfo({ title, text, testIDPrefix }: Readonly<PodCardInfoProps>) {
  const spotsColor = text.fewLeft ? '$warning' : '$muted';
  return (
    <YStack flex={1} gap={8} paddingTop={8} paddingHorizontal={16}>
      <XStack alignItems="center" gap={16}>
        <DateBlock day={text.day} month={text.month} testID={`${testIDPrefix}-date`} />
        <YStack flex={1} minWidth={0}>
          <Text
            testID={`${testIDPrefix}-title`}
            fontSize={16}
            lineHeight={24}
            fontWeight="600"
            color="$color"
            numberOfLines={1}
          >
            {title}
          </Text>
          <Text
            testID={`${testIDPrefix}-when`}
            fontSize={13}
            lineHeight={20}
            color="$muted"
            numberOfLines={1}
          >
            {text.whenText}
          </Text>
        </YStack>
      </XStack>
      <XStack alignItems="center" justifyContent="space-between" gap={8} height={24}>
        <Text
          testID={`${testIDPrefix}-price`}
          flexShrink={1}
          fontSize={16}
          lineHeight={24}
          fontWeight="700"
          color="$color"
          numberOfLines={1}
        >
          {text.priceText}
        </Text>
        <Text testID={`${testIDPrefix}-spots`} fontSize={13} color="$muted" numberOfLines={1}>
          {text.joiningText ? `${text.joiningText} · ` : null}
          <Text color={spotsColor} fontWeight={text.fewLeft ? '600' : '400'}>
            {text.spotsText}
          </Text>
        </Text>
      </XStack>
    </YStack>
  );
}
