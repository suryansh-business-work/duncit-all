import { useEffect } from 'react';
import { MaterialIcons } from '@expo/vector-icons';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { Text, XStack, YStack } from 'tamagui';
import { formatFoodRating } from '@duncit/utils';

import { Stars } from '@/components/details/ProductReviews/Stars';
import { DuncitButton } from '@/components/DuncitButton';
import { SectionHeader } from '@/components/SectionHeader';
import { SurfaceCard } from '@/components/SurfaceCard';
import { useThemeColors } from '@/hooks/useThemeColors';
import { useTranslation } from '@/hooks/useTranslation';
import { useVenueDuncitRating, type VenueDuncitRating } from '@/hooks/useVenueFeedback';
import type { RootStackParamList } from '@/navigation/types';
import { formatDate } from '@/utils/date-format';

const RECENT_STAR_SIZE = 16;

/**
 * The venue's Duncit rating on its page: Duncit guests' feedback and
 * food-order ratings, never Google's. Says what the number is made of, shows a
 * few recent words, and opens the feedback form. Nothing shows while it loads
 * or when it cannot be read. Tamagui twin of mWeb's Duncit rating card.
 */
export function VenueDuncitRatingCard({
  venueId,
  onLoaded,
}: Readonly<{
  venueId: string;
  /** Hands the rating up, so the venue's summary shows it without asking again. */
  onLoaded?: (rating: VenueDuncitRating) => void;
}>) {
  const { t } = useTranslation();
  const { warning } = useThemeColors();
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const rating = useVenueDuncitRating(venueId);
  useEffect(() => {
    if (rating) onLoaded?.(rating);
  }, [rating, onLoaded]);
  if (!rating) return null;
  const count = String(rating.count);

  return (
    <SurfaceCard gap={12} testID="venue-duncit-rating">
      <SectionHeader title={t('venueFeedback.rating.title')} />
      {rating.count > 0 ? (
        <XStack alignItems="center" gap={6}>
          <MaterialIcons name="star" size={22} color={warning} />
          <Text testID="venue-duncit-rating-average" fontSize={20} fontWeight="700" color="$color">
            {formatFoodRating(rating.average)}
          </Text>
          <Text fontSize={13} color="$muted">
            {t('venueFeedback.rating.count', { vars: { count } })}
          </Text>
        </XStack>
      ) : (
        <Text testID="venue-duncit-rating-none" fontSize={14} color="$muted">
          {t('venueFeedback.rating.none')}
        </Text>
      )}
      <Text fontSize={12} color="$muted">
        {t('venueFeedback.rating.about')}
      </Text>
      {rating.recent.length ? (
        <YStack gap={10}>
          <Text fontSize={14} fontWeight="600" color="$color">
            {t('venueFeedback.rating.recent')}
          </Text>
          {rating.recent.map((row) => (
            <YStack key={row.id} gap={4} testID={`venue-duncit-rating-recent-${row.id}`}>
              <XStack alignItems="center" gap={8}>
                <Stars value={row.overall} size={RECENT_STAR_SIZE} />
                <Text fontSize={12} color="$muted">
                  {formatDate(row.created_at)}
                </Text>
              </XStack>
              {row.comment ? (
                <Text fontSize={13} color="$color">
                  {row.comment}
                </Text>
              ) : null}
            </YStack>
          ))}
        </YStack>
      ) : null}
      <DuncitButton
        testID="venue-duncit-rating-rate"
        label={t('venueFeedback.rating.rate')}
        variant="outline"
        fullWidth
        onPress={() => navigation.navigate('VenueFeedback', { venueId })}
      />
    </SurfaceCard>
  );
}
