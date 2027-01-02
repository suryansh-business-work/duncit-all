import { useWindowDimensions } from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';
import { Text, XStack, YStack } from 'tamagui';

import { radii } from '@duncit/auth-tokens';
import { PRESS_STYLE } from '@duncit/buttons-native';
import { coverImageUrl, POD_COVER_RATIO } from '@duncit/utils';

import { PressScale } from '@/animations/PressScale';
import { AppImage } from '@/components/AppImage';
import { SurfaceCard } from '@/components/SurfaceCard';
import { ClubPodRow } from '@/components/home/ClubPodRow';
import { ImagePill } from '@/components/home/PodCardParts';
import type { HomeClub, HomePod } from '@/hooks/useHomeFeed';
import { useThemeColors } from '@/hooks/useThemeColors';
import { useTranslation } from '@/hooks/useTranslation';
import { clubMetaText } from '@/utils/club-format';
import { hitSlopFor } from '@/utils/hit-slop';

interface Props {
  club: HomeClub;
  /** The club's live pods. */
  podCount?: number;
  /** Its soonest pod still to come, named at the foot of the card. */
  nextPod?: HomePod;
  category?: { name: string; icon?: string | null };
  onPress?: () => void;
  onOpenPod?: (pod: HomePod) => void;
}

/** A club on the Clubs tab: its cover edge to edge with the category on it, the
 * name, where and how many, and its next pod. mWeb twin: clubs-page/ClubListCard. */
export function ClubCard({
  club,
  podCount = 0,
  nextPod,
  category,
  onPress,
  onOpenPod,
}: Readonly<Props>) {
  const { t } = useTranslation();
  const { accent } = useThemeColors();
  const pillWidth = useWindowDimensions().width - 48;
  const image = coverImageUrl(club.club_feature_images_and_videos);
  const meta = clubMetaText(club, t);
  const count = t('mweb.clubsPage.podCount', { count: podCount });
  const verified = club.is_verified ? t('mweb.explore.verifiedClub') : '';

  return (
    <SurfaceCard borderRadius={radii.xs} padding={0} borderWidth={0} overflow="hidden">
      <PressScale
        testID={`club-card-${club.club_id}`}
        accessibilityLabel={[club.club_name, verified, meta].filter(Boolean).join(', ')}
        onPress={onPress}
      >
        <YStack
          aspectRatio={POD_COVER_RATIO}
          backgroundColor="$soft"
          alignItems="center"
          justifyContent="center"
        >
          {image ? (
            <AppImage
              source={{ uri: image }}
              style={{ width: '100%', height: '100%' }}
              resizeMode="cover"
            />
          ) : (
            <MaterialIcons name="groups" size={40} color={accent} />
          )}
          {category ? (
            <ImagePill label={category.name} icon={category.icon} maxWidth={pillWidth} />
          ) : null}
        </YStack>
        <YStack gap={4} padding={16}>
          <XStack gap={6} alignItems="center">
            <Text
              flexShrink={1}
              fontSize={18}
              lineHeight={26}
              fontWeight="700"
              color="$color"
              numberOfLines={1}
            >
              {club.club_name}
            </Text>
            {club.is_verified ? <MaterialIcons name="verified" size={16} color={accent} /> : null}
          </XStack>
          {meta ? (
            <Text fontSize={13} color="$muted" numberOfLines={1}>
              {meta}
            </Text>
          ) : null}
          {club.club_description ? (
            <Text fontSize={14} lineHeight={20} color="$muted" numberOfLines={2}>
              {club.club_description}
            </Text>
          ) : null}
          {nextPod ? null : (
            <Text fontSize={13} fontWeight="600" color="$accent">
              {count}
            </Text>
          )}
        </YStack>
      </PressScale>
      {nextPod ? (
        <XStack borderTopWidth={1} borderColor="$borderColor" paddingVertical={4}>
          <YStack flex={1} minWidth={0}>
            <ClubPodRow pod={nextPod} hideThumb onPress={() => onOpenPod?.(nextPod)} />
          </YStack>
          <XStack
            hitSlop={hitSlopFor(20)}
            testID={`club-card-${club.club_id}-pods`}
            role="button"
            aria-label={`${club.club_name}, ${count}`}
            tabIndex={0}
            onPress={onPress}
            alignItems="center"
            minWidth={56}
            justifyContent="flex-end"
            paddingHorizontal={16}
            pressStyle={PRESS_STYLE.row}
          >
            <Text fontSize={13} fontWeight="600" color="$accent">
              {count}
            </Text>
          </XStack>
        </XStack>
      ) : null}
    </SurfaceCard>
  );
}
