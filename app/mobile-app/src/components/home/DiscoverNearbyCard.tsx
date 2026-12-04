import { MaterialIcons } from '@expo/vector-icons';
import { Text, XStack, YStack } from 'tamagui';

import { FeatureCard, PillCta } from '@/components/ui-standard';
import { useBrandingAppearance } from '@/hooks/useBrandingAppearance';
import { useLocations } from '@/hooks/useLocations';
import { useThemeColors } from '@/hooks/useThemeColors';
import { useTranslation } from '@/hooks/useTranslation';

import { NearbyRadarArt } from './NearbyRadarArt';

/**
 * Home's way into Discover pods near you, as the standard's feature card: the
 * title, where you are (the header's area and city), the "See on Map" pill,
 * and live radar art on the right, over Admin › Branding's map picture when
 * one is set. mWeb twin: home-page/DiscoverNearbyCard.
 */
export function DiscoverNearbyCard({ onPress }: Readonly<{ onPress: () => void }>) {
  const { t } = useTranslation();
  const { muted } = useThemeColors();
  const { cityLabel, zoneName } = useLocations();
  const where = [zoneName, cityLabel].filter(Boolean).join(', ');
  const map = useBrandingAppearance()?.home_discover_card_image_url?.trim() || undefined;
  return (
    <FeatureCard
      testID="discover-nearby-card"
      media={<NearbyRadarArt map={map} />}
      mediaWidth="48%"
      contentWidth="68%"
    >
      <Text
        role="heading"
        fontSize={18}
        fontWeight="700"
        letterSpacing={-0.2}
        color="$color"
        numberOfLines={2}
      >
        {t('discoverNearby.entryTitle')}
      </Text>
      {where ? (
        <XStack testID="discover-nearby-where" alignItems="center" gap={4}>
          <MaterialIcons name="location-on" size={16} color={muted} />
          <Text flexShrink={1} fontSize={13} color="$muted" numberOfLines={1}>
            {where}
          </Text>
        </XStack>
      ) : null}
      <YStack paddingTop={8}>
        <PillCta
          testID="discover-nearby-open"
          variant="ink"
          label={t('discoverNearby.seeOnMap')}
          onPress={onPress}
        />
      </YStack>
    </FeatureCard>
  );
}
