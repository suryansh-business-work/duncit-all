import { StyleSheet, useWindowDimensions } from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';
import { Text, XStack, YStack } from 'tamagui';
import { radii } from '@duncit/auth-tokens';
import { PRESS_STYLE } from '@duncit/buttons-native';

import { AppImage } from '@/components/AppImage';
import { MediaScrim } from '@/components/MediaScrim';
import { SurfaceCard } from '@/components/SurfaceCard';
import { TrackedView, podExposure } from '@/components/clickstream';
import { ClubPodRow } from '@/components/home/ClubPodRow';
import { ImagePill } from '@/components/home/PodCardParts';
import type { ClubWithPods, HomeClub, HomePod } from '@/hooks/useHomeFeed';
import { useThemeColors } from '@/hooks/useThemeColors';
import { useTranslation } from '@/hooks/useTranslation';
import { clubImageUrl, clubMetaText } from '@/utils/club-format';

interface ClubSectionProps extends ClubWithPods {
  onOpenPod: (pod: HomePod) => void;
  /** The category pill over the club's photo (mock: "Sports"). */
  categoryLabelOf?: (pod: HomePod) => string | null;
  /** That category's icon, inside the pill. */
  categoryIconOf?: (pod: HomePod) => string | null | undefined;
  onOpenClub: (club: HomeClub) => void;
}

/** The widest a club's card gets — mWeb's CLUB_CARD_WIDTH. */
const CARD_MAX_WIDTH = 320;
/** The pods a card names; the club's own page has the rest. */
const PODS_SHOWN = 2;

/** One club on Home: its photo with its name over it (opens the club), then its
 * next pods and a link to the club for the rest — RN port of mWeb's ClubSection. */
export function ClubSection({
  club,
  pods,
  onOpenPod,
  onOpenClub,
  categoryLabelOf,
  categoryIconOf,
}: Readonly<ClubSectionProps>) {
  const { t } = useTranslation();
  const { accent } = useThemeColors();
  const sectionTestID = `club-section-${club.club_id}`;
  // Leaves the next club's card peeking in on a small phone.
  const width = Math.min(CARD_MAX_WIDTH, useWindowDimensions().width - 64);
  const image = clubImageUrl(club);
  const meta = clubMetaText(club, t);
  const [firstPod] = pods;
  const category = firstPod ? categoryLabelOf?.(firstPod) : null;
  const categoryIcon = firstPod ? categoryIconOf?.(firstPod) : null;
  const open = () => onOpenClub(club);
  const hidden = pods.length - PODS_SHOWN;
  const more =
    hidden === 1
      ? t('mweb.home.clubMorePodsOne')
      : t('mweb.home.clubMorePodsMany', { count: hidden });

  return (
    <SurfaceCard
      testID={sectionTestID}
      width={width}
      padding={0}
      borderRadius={radii.xs}
      borderWidth={0}
      paddingBottom={8}
      overflow="hidden"
    >
      <YStack
        testID={`${sectionTestID}-see-all`}
        role="button"
        aria-label={[club.club_name, meta].filter(Boolean).join(', ')}
        tabIndex={0}
        onPress={open}
        height={144}
        justifyContent="flex-end"
        backgroundColor="$primary"
        pressStyle={PRESS_STYLE.surface}
      >
        {image ? <AppImage source={{ uri: image }} style={StyleSheet.absoluteFill} /> : null}
        {category ? <ImagePill label={category} icon={categoryIcon} maxWidth={width - 16} /> : null}
        <YStack paddingHorizontal={16} paddingBottom={12} zIndex={1}>
          <MediaScrim />
          <XStack alignItems="center" gap={4}>
            <Text
              testID={`${sectionTestID}-header-title`}
              role="heading"
              flexShrink={1}
              fontSize={16}
              lineHeight={24}
              fontWeight="600"
              color="white"
              numberOfLines={1}
            >
              {club.club_name}
            </Text>
            {club.is_verified ? <MaterialIcons name="verified" size={16} color="white" /> : null}
          </XStack>
          {meta ? (
            <Text fontSize={13} lineHeight={16} color="white" numberOfLines={1}>
              {meta}
            </Text>
          ) : null}
        </YStack>
      </YStack>
      <YStack paddingTop={8}>
        {pods.slice(0, PODS_SHOWN).map((pod, index) => (
          <TrackedView key={pod.id} {...podExposure(sectionTestID, pod.id, index)}>
            <ClubPodRow pod={pod} onPress={() => onOpenPod(pod)} />
          </TrackedView>
        ))}
        {hidden > 0 ? (
          <XStack
            testID={`${sectionTestID}-more`}
            role="button"
            aria-label={`${club.club_name}, ${more}`}
            tabIndex={0}
            onPress={open}
            height={48}
            alignItems="center"
            paddingHorizontal={16}
            pressStyle={PRESS_STYLE.row}
          >
            <Text fontSize={14} fontWeight="600" color="$accent">
              {more}
            </Text>
            <MaterialIcons name="chevron-right" size={18} color={accent} />
          </XStack>
        ) : null}
      </YStack>
    </SurfaceCard>
  );
}
