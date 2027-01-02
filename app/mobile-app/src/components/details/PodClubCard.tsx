import { StyleSheet } from 'react-native';
import { Text, YStack } from 'tamagui';
import { radii } from '@duncit/auth-tokens';
import { coverImageUrl } from '@duncit/utils';
import { PRESS_STYLE } from '@duncit/buttons-native';

import { AppImage } from '@/components/AppImage';
import { MediaScrim } from '@/components/MediaScrim';
import { CategoryBreadcrumb } from '@/components/CategoryBreadcrumb';
import type { PodDetail } from '@/hooks/useDetails';
import { useTranslation } from '@/hooks/useTranslation';

type PodClub = NonNullable<PodDetail['club']>;

/** The club on the Pod Detail page: its cover with its name over it, which
 * opens the club, then its category and what it is about. mWeb twin:
 * PodClubSection. */
export function PodClubCard({
  club,
  categoryCrumbs = [],
  onOpenClub,
}: Readonly<{ club: PodClub; categoryCrumbs?: readonly string[]; onOpenClub: () => void }>) {
  const { t } = useTranslation();
  const cover = coverImageUrl(club.club_feature_images_and_videos);

  return (
    <YStack gap={12}>
      <YStack
        testID="pod-view-club"
        role="button"
        tabIndex={0}
        aria-label={[club.club_name, t('mweb.podDetails.viewClub')].filter(Boolean).join(', ')}
        onPress={onOpenClub}
        height={144}
        borderRadius={radii.xs}
        overflow="hidden"
        justifyContent="flex-end"
        backgroundColor="$primary"
        pressStyle={PRESS_STYLE.surface}
      >
        {cover ? <AppImage source={{ uri: cover }} style={StyleSheet.absoluteFill} /> : null}
        <YStack paddingHorizontal={16} paddingBottom={12} zIndex={1}>
          <MediaScrim />
          <Text fontSize={16} lineHeight={24} fontWeight="600" color="white" numberOfLines={1}>
            {club.club_name}
          </Text>
          <Text fontSize={13} lineHeight={16} color="white">
            {t('mweb.podDetails.viewClub')}
          </Text>
        </YStack>
      </YStack>
      <CategoryBreadcrumb crumbs={categoryCrumbs} />
      {club.club_description ? (
        <Text fontSize={14} lineHeight={20} color="$muted" numberOfLines={2}>
          {club.club_description}
        </Text>
      ) : null}
    </YStack>
  );
}
