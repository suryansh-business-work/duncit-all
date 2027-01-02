import { Text, XStack, YStack } from 'tamagui';
import { radii } from '@duncit/auth-tokens';
import { PRESS_STYLE } from '@duncit/buttons-native';

import { DateBlock } from '@/components/ui-standard';
import type { PodCardPod } from '@/components/home/PodCard';
import { useTranslation } from '@/hooks/useTranslation';
import { podCardText } from '@/utils/pod-card-text';
import { podImageUrl } from '@/utils/pod-format';
import { imageSourceUrl, isVideoUrl, podCoverHeight } from '@duncit/utils';
import { WholePicture } from '@/components/WholePicture';

/** A thumbnail's widest render in device pixels. */
const THUMB_WIDTH = 240;
const THUMB_BOX_WIDTH = 72;

interface Props {
  pod: PodCardPod;
  onPress: () => void;
  /** The Clubs tab's card already shows a photo, so its row leaves it out. */
  hideThumb?: boolean;
  /** On the page itself rather than inside a card: no side padding. */
  flush?: boolean;
  /** One more fact after the time and price, e.g. the area. */
  detail?: string | null;
}

/** One pod inside a club's card: the date block, the title over the time and
 * price, and its photo. mWeb twin: home-page/ClubPodRow. */
export function ClubPodRow({
  pod,
  onPress,
  hideThumb = false,
  flush = false,
  detail,
}: Readonly<Props>) {
  const { t } = useTranslation();
  const text = podCardText(pod, t);
  const stored = podImageUrl(pod);
  const image = stored && !isVideoUrl(stored) ? imageSourceUrl(stored, THUMB_WIDTH) : null;
  const thumb =
    image && !hideThumb ? (
      <YStack
        width={THUMB_BOX_WIDTH}
        height={podCoverHeight(THUMB_BOX_WIDTH)}
        borderRadius={radii.xs}
        overflow="hidden"
      >
        <WholePicture uri={image} />
      </YStack>
    ) : null;
  return (
    <XStack
      testID={`pod-card-${pod.pod_id}`}
      role="button"
      aria-label={[text.label, detail?.trim()].filter(Boolean).join(', ')}
      tabIndex={0}
      onPress={onPress}
      height={72}
      alignItems="center"
      gap={12}
      paddingHorizontal={flush ? 0 : 16}
      pressStyle={PRESS_STYLE.row}
    >
      <DateBlock day={text.day} month={text.month} />
      <YStack flex={1} minWidth={0}>
        <Text fontSize={15} lineHeight={24} fontWeight="600" color="$color" numberOfLines={1}>
          {pod.pod_title}
        </Text>
        <Text fontSize={13} lineHeight={20} color="$muted" numberOfLines={1}>
          {[text.timeText, text.priceText, detail?.trim()].filter(Boolean).join(' · ')}
        </Text>
      </YStack>
      {thumb}
    </XStack>
  );
}
