import { MaterialIcons } from '@expo/vector-icons';
import { Text, XStack, YStack } from 'tamagui';
import { radii, spacing } from '@duncit/auth-tokens';
import { PRESS_STYLE } from '@duncit/buttons-native';

import { SurfaceCard } from '@/components/SurfaceCard';
import { useThemeColors } from '@/hooks/useThemeColors';
import { useTranslation } from '@/hooks/useTranslation';

const STARS = [1, 2, 3, 4, 5];

/** After a pod: five stars that open its feedback form, where the rating is
 * given and saved. mWeb twin: RateVisitCard. */
export function RateVisitCard({ onRate }: Readonly<{ onRate: () => void }>) {
  const { primary } = useThemeColors();
  const { t } = useTranslation();
  return (
    <SurfaceCard
      testID="ph-rate"
      borderRadius={radii.xl}
      padding={spacing.card}
      alignItems="center"
    >
      <Text role="heading" fontSize={16} fontWeight="700" color="$color">
        {t('mweb.podHistory.howWasIt')}
      </Text>
      <Text fontSize={14} color="$muted" textAlign="center" marginTop={spacing.xs}>
        {t('mweb.podHistory.howWasItBody')}
      </Text>
      <XStack justifyContent="center" marginTop={spacing.xs}>
        {STARS.map((star) => (
          <YStack
            key={star}
            testID={`ph-rate-${star}`}
            role="button"
            tabIndex={0}
            aria-label={t('mweb.podHistory.rateStar', { vars: { count: star } })}
            onPress={onRate}
            width={48}
            height={48}
            alignItems="center"
            justifyContent="center"
            pressStyle={PRESS_STYLE.control}
          >
            <MaterialIcons name="star-border" size={38} color={primary} />
          </YStack>
        ))}
      </XStack>
    </SurfaceCard>
  );
}
