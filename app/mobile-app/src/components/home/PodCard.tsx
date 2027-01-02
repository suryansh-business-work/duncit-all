import { MaterialIcons } from '@expo/vector-icons';
import { YStack } from 'tamagui';

import { PressScale } from '@/animations/PressScale';
import { WholePicture } from '@/components/WholePicture';
import { SurfaceCard } from '@/components/SurfaceCard';
import { ImagePill, PodCardInfo } from '@/components/home/PodCardParts';
import { TicketEdge } from '@/components/ui-standard';
import type { HomePod } from '@/hooks/useHomeFeed';
import { useThemeColors } from '@/hooks/useThemeColors';
import { useTranslation } from '@/hooks/useTranslation';
import { podCardText } from '@/utils/pod-card-text';
import { podImageUrl } from '@/utils/pod-format';
import { radii } from '@duncit/auth-tokens';
import { imageSourceUrl, isVideoUrl, podCoverHeight } from '@duncit/utils';

/** A card's widest render in device pixels — mWeb's twin asks for the same. */
const CARD_IMAGE_WIDTH = 720;
/** Every card is this tall at any width, so a rail's cards line up and the
 * full lists can size their rows up front. mWeb's PodCard draws the same. */
/** What the ticket edge and the text under the 16:9 photo take. */
const INFO_HEIGHT = 120;
/** The width every Home rail gives its cards — mWeb's PodCard is fixed at it. */
export const POD_CARD_RAIL_WIDTH = 304;
/** A rail card's height; a wider list card is taller with its photo. */
export const POD_CARD_HEIGHT = podCoverHeight(POD_CARD_RAIL_WIDTH) + INFO_HEIGHT;

/** Only the home feed selects attendance (it feeds Previous Pods), and saved,
 * profile and search pods reach the card without it. Those queries skip the
 * locality, end time, location and interest mark too: the card works without
 * them. */
type PodCardOptional =
  | 'attendance'
  | 'locality'
  | 'pod_end_date_time'
  | 'location_id'
  | 'matches_interests';
export type PodCardPod = Omit<HomePod, PodCardOptional> & Partial<Pick<HomePod, PodCardOptional>>;

interface PodCardProps {
  pod: PodCardPod;
  width?: number;
  onPress?: () => void;
  /** Show the place/address line. Off in the home feed (addresses are hidden there). */
  showPlace?: boolean;
  /** The category pill over the image (mock: "Sports"). */
  categoryLabel?: string | null;
  /** That category's icon, inside the pill. */
  categoryIcon?: string | null;
}

/**
 * The event card, as a ticket: the photo with the category at its top-left,
 * the tear line, then the date block beside the title and the time and place,
 * and at the foot the price and who is coming. Saving a pod is on its details
 * screen, not on a list card. Tamagui twin of mWeb's PodCard.
 */
export function PodCard({
  pod,
  width = POD_CARD_RAIL_WIDTH,
  onPress,
  showPlace = true,
  categoryLabel,
  categoryIcon,
}: Readonly<PodCardProps>) {
  const { muted } = useThemeColors();
  const { t } = useTranslation();
  const stored = podImageUrl(pod);
  // Card-sized copy of a photo (3-4x fewer bytes). A video address is left alone:
  // resizing one is ImageKit's metered video re-encode.
  const image = stored && !isVideoUrl(stored) ? imageSourceUrl(stored, CARD_IMAGE_WIDTH) : stored;
  const text = podCardText(pod, t, showPlace);
  const testIDPrefix = `pod-card-${pod.pod_id}`;

  return (
    <PressScale testID={testIDPrefix} accessibilityLabel={text.label} onPress={onPress}>
      <SurfaceCard
        width={width}
        height={podCoverHeight(width) + INFO_HEIGHT}
        padding={0}
        borderRadius={radii.xs}
        borderWidth={0}
        overflow="hidden"
      >
        <YStack
          testID={`${testIDPrefix}-photo`}
          height={podCoverHeight(width)}
          backgroundColor="$soft"
        >
          {image ? (
            <WholePicture uri={image} />
          ) : (
            <YStack flex={1} alignItems="center" justifyContent="center">
              <MaterialIcons name="event" size={40} color={muted} />
            </YStack>
          )}
          {categoryLabel ? (
            <ImagePill label={categoryLabel} icon={categoryIcon} maxWidth={width - 16} />
          ) : null}
        </YStack>
        <TicketEdge />
        <PodCardInfo title={pod.pod_title} text={text} testIDPrefix={testIDPrefix} />
      </SurfaceCard>
    </PressScale>
  );
}
