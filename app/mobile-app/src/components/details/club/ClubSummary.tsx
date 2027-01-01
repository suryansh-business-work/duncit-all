import { MaterialIcons } from '@expo/vector-icons';
import { Text, XStack, YStack } from 'tamagui';

import { CategoryBreadcrumb } from '@/components/CategoryBreadcrumb';
import type { ClubDetail } from '@/hooks/useDetails';
import { useThemeColors } from '@/hooks/useThemeColors';
import { useTranslation } from '@/hooks/useTranslation';
import { TourAnchor } from '@/tours/TourAnchor';

/** What the club is, on the page ground: its rating, the name with its verified
 * mark, its category and the description. mWeb twin: ClubSummaryHeader. */
export function ClubSummary({
  club,
  categoryCrumbs,
}: Readonly<{ club: ClubDetail; categoryCrumbs: readonly string[] }>) {
  const { t } = useTranslation();
  const { accent } = useThemeColors();
  const ratings = club.ratings_count ?? 0;

  return (
    <TourAnchor tour="club" anchor="club-header">
      <YStack testID="club-summary-header" gap={10}>
        {ratings > 0 ? (
          <XStack
            testID="club-summary-rating"
            alignSelf="flex-start"
            alignItems="center"
            gap={6}
            height={32}
            paddingHorizontal={12}
            borderRadius={999}
            backgroundColor="$soft"
          >
            <MaterialIcons name="star" size={16} color={accent} />
            <Text fontSize={13} fontWeight="700" color="$accent">
              {`${(club.rating ?? 0).toFixed(1)} · ${t('mweb.clubDetails.ratings', { count: ratings })}`}
            </Text>
          </XStack>
        ) : null}
        <XStack alignItems="center" gap={8}>
          <Text
            testID="club-summary-title"
            role="heading"
            flexShrink={1}
            fontSize={28}
            lineHeight={34}
            fontWeight="700"
            letterSpacing={-0.5}
            color="$color"
          >
            {club.club_name}
          </Text>
          {club.is_verified ? (
            <XStack
              testID="club-summary-verified"
              role="img"
              aria-label={t('mweb.explore.verifiedClub')}
            >
              <MaterialIcons name="verified" size={22} color={accent} />
            </XStack>
          ) : null}
        </XStack>
        <CategoryBreadcrumb crumbs={categoryCrumbs} />
        {club.club_description ? (
          <Text fontSize={14} color="$muted" lineHeight={20}>
            {club.club_description}
          </Text>
        ) : null}
      </YStack>
    </TourAnchor>
  );
}
