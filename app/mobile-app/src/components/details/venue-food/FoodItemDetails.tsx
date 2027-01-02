import { useState, type ReactNode } from 'react';
import { ScrollView } from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';
import { Text, XStack, YStack } from 'tamagui';
import { radii, spacing } from '@duncit/auth-tokens';
import { FOOD_ORDER_LIMITS, type VenueFoodItem } from '@duncit/utils';

import { RiseItem } from '@/animations/RiseItem';
import { CartNoticeChip } from '@/components/cart/CartNoticeChip';
import { CartQuantityControl } from '@/components/cart/CartQuantityControl';
import { cartControlLabels } from '@/components/cart/cartControlLabels';
import { ImageViewerModal } from '@/components/ImageViewerModal';
import { PinnedActions } from '@/components/PinnedActions';
import { SurfaceCard } from '@/components/SurfaceCard';
import { useCartControlNotice } from '@/hooks/useCartControlNotice';
import { useFoodCart } from '@/hooks/useFoodCart';
import type { PublicVenueDetails } from '@/hooks/useHostsVenues';
import { useOwnPublicPage } from '@/hooks/useOwnPublicPage';
import { usePublicFinance } from '@/hooks/usePublicFinance';
import { useThemeColors } from '@/hooks/useThemeColors';
import { useTranslation } from '@/hooks/useTranslation';

import { DietMark } from './DietMark';
import { FoodItemPhoto } from './FoodItemPhoto';
import { FoodItemPrice } from './FoodItemPrice';
import { FoodItemVideos } from './FoodItemVideos';
import { FoodRatingBadge } from './FoodRatingBadge';
import { SpiceMark } from './SpiceMark';

interface Props {
  venue: PublicVenueDetails;
  item: VenueFoodItem;
  /** The screen's way back, pinned beside the quantity. */
  action?: ReactNode;
}

const PHOTO_HEIGHT = 240;
const THUMB_SIZE = 64;
/**
 * A dish's own screen body: its photos (each opens the viewer), diet and heat
 * marks, name, price and description, the venue's food rating, and — when the
 * venue takes orders — the same cart control the menu card has, on the same
 * cart (kept per venue on the device; the menu re-reads it on return).
 * Tamagui twin of mWeb's venue-food-item-page/FoodItemDetails.
 */
export function FoodItemDetails({ venue, item, action }: Readonly<Props>) {
  const { t } = useTranslation();
  const { currency } = usePublicFinance();
  const { muted } = useThemeColors();
  const cart = useFoodCart(
    venue.id,
    venue.food_menu,
    venue.food_ordering.discount_pct,
    venue.food_ordering,
  );
  const labels = cartControlLabels(t, item.name);
  const quantity = cart.quantityOf(item.id);
  const notice = useCartControlNotice(quantity, cart.hydrated);
  const [zoom, setZoom] = useState<number | null>(null);
  // The owner looking at their own dish gets no cart control: nobody orders from themselves.
  const ownPage = useOwnPublicPage(venue.owner_user_id);
  const canOrder = venue.food_ordering.enabled && item.is_available && !ownPage;
  const [cover] = item.images;
  const viewLabel = t('mweb.venueFood.viewImage', { vars: { name: item.name } });

  return (
    <YStack gap={spacing.lg} testID={`food-item-details-${item.id}`}>
      <RiseItem index={0}>
        {cover ? (
          <FoodItemPhoto
            uri={cover}
            label={viewLabel}
            size={{ height: PHOTO_HEIGHT }}
            onPress={() => setZoom(0)}
          />
        ) : (
          <YStack
            height={PHOTO_HEIGHT}
            borderRadius={radii.xs}
            backgroundColor="$soft"
            alignItems="center"
            justifyContent="center"
          >
            <MaterialIcons name="restaurant" size={40} color={muted} />
          </YStack>
        )}
      </RiseItem>
      {item.images.length > 1 ? (
        <RiseItem index={1}>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={{ gap: 8 }}
            testID="food-item-thumbs"
          >
            {item.images.map((src, index) => (
              <FoodItemPhoto
                key={src}
                uri={src}
                label={viewLabel}
                size={{ width: THUMB_SIZE, height: THUMB_SIZE }}
                onPress={() => setZoom(index)}
              />
            ))}
          </ScrollView>
        </RiseItem>
      ) : null}
      <RiseItem index={2}>
        <SurfaceCard gap={spacing.sm}>
          <CartNoticeChip
            notice={notice}
            labels={labels}
            testID={`food-item-details-${item.id}-notice`}
          />
          <XStack alignItems="center" gap={6}>
            <DietMark diet={item.diet} />
            <SpiceMark level={item.spice_level} showNone />
          </XStack>
          <Text role="heading" fontSize={20} fontWeight="700" color="$color">
            {item.name}
          </Text>
          <FoodRatingBadge venueId={venue.id} />
          <FoodItemPrice item={item} currency={currency} />
          {item.is_available ? null : (
            <XStack
              testID="food-item-details-unavailable"
              alignSelf="flex-start"
              borderRadius={999}
              paddingHorizontal={10}
              paddingVertical={4}
              backgroundColor="$soft"
            >
              <Text fontSize={12} fontWeight="600" color="$color">
                {t('mweb.venueFood.unavailable')}
              </Text>
            </XStack>
          )}
          {cart.atMaxLines ? (
            <Text role="alert" fontSize={13} color="$danger">
              {t('mweb.venueFood.maxLines', { vars: { max: String(FOOD_ORDER_LIMITS.maxLines) } })}
            </Text>
          ) : null}
          {item.description ? (
            <Text fontSize={14} color="$muted" lineHeight={20}>
              {item.description}
            </Text>
          ) : null}
          <FoodItemVideos item={item} />
        </SurfaceCard>
      </RiseItem>
      {canOrder || action ? (
        <PinnedActions testID="food-item-actions">
          <XStack alignItems="center" gap={spacing.md}>
            {canOrder ? (
              <CartQuantityControl
                quantity={quantity}
                max={FOOD_ORDER_LIMITS.maxQuantity}
                labels={labels}
                disabled={!cart.hydrated}
                onChange={(next) => cart.setQuantity(item.id, next)}
                testIdPrefix={`food-item-details-${item.id}`}
              />
            ) : null}
            <YStack flex={1}>{action}</YStack>
          </XStack>
        </PinnedActions>
      ) : null}
      <ImageViewerModal images={item.images} index={zoom} onClose={() => setZoom(null)} />
    </YStack>
  );
}
