import { ScrollView } from 'react-native';
import { Text, XStack, YStack } from 'tamagui';
import { radii } from '@duncit/auth-tokens';
import { PRESS_STYLE } from '@duncit/buttons-native';

import { AppImage } from '@/components/AppImage';
import { SectionHeader } from '@/components/SectionHeader';
import { FoodItemPrice } from '@/components/details/venue-food/FoodItemPrice';
import { FoodRunningOrders } from '@/components/details/venue-food/FoodRunningOrders';
import type { PublicVenueDetails } from '@/hooks/useHostsVenues';
import { usePublicFinance } from '@/hooks/usePublicFinance';
import { useTranslation } from '@/hooks/useTranslation';

/** How many dishes the rail shows; "Full menu" has the rest. */
const PREVIEW = 6;
const CARD_WIDTH = 150;
const IMAGE_STYLE = { width: CARD_WIDTH, height: 102, borderRadius: radii.xs };

/** A taste of the menu on the venue page — any order still running, then a
 * rail of dishes that opens the full menu. mWeb twin: VenueDetailsPage/VenueFoodPreview. */
export function VenueFoodPreview({
  venue,
  onOpen,
}: Readonly<{ venue: PublicVenueDetails; onOpen: () => void }>) {
  const { t } = useTranslation();
  const { currency } = usePublicFinance();
  const dishes = venue.food_menu.filter((dish) => dish.is_available).slice(0, PREVIEW);

  return (
    <YStack testID="venue-food-preview" gap={12}>
      <SectionHeader
        testID="venue-food-preview-header"
        title={t('mweb.venueFood.menuTitle')}
        actionLabel={t('mweb.venueDetailsPage.fullMenu')}
        actionTestID="venue-food-full-menu"
        onAction={onOpen}
      />
      <FoodRunningOrders venueId={venue.id} />
      <ScrollView horizontal showsHorizontalScrollIndicator={false}>
        <XStack gap={12}>
          {dishes.map((dish) => (
            <YStack
              key={dish.id}
              testID={`venue-food-preview-${dish.id}`}
              role="button"
              tabIndex={0}
              aria-label={dish.name}
              onPress={onOpen}
              pressStyle={PRESS_STYLE.surface}
              width={CARD_WIDTH}
              gap={4}
            >
              {dish.images[0] ? (
                <AppImage source={{ uri: dish.images[0] }} style={IMAGE_STYLE} resizeMode="cover" />
              ) : null}
              <Text fontSize={14} fontWeight="700" color="$color" numberOfLines={1}>
                {dish.name}
              </Text>
              <FoodItemPrice item={dish} currency={currency} />
            </YStack>
          ))}
        </XStack>
      </ScrollView>
    </YStack>
  );
}
