import { YStack } from 'tamagui';

import { FoodDeskFrame } from '@/components/venue-food-desk/FoodDeskFrame';
import { VenueFoodCouponsBody } from '@/components/venue-food-desk/VenueFoodCouponsBody';
import { VenueFoodDashboardBody } from '@/components/venue-food-desk/VenueFoodDashboardBody';
import { VenueFoodOrdersBody } from '@/components/venue-food-desk/VenueFoodOrdersBody';
import { VenueKitchenScreensCard } from '@/components/venue-food-desk/VenueKitchenScreensCard';
import { VenueFoodMenuBody } from '@/components/venue-food-desk/menu/VenueFoodMenuBody';
import { useTranslation } from '@/hooks/useTranslation';

/**
 * Venue Options → the food desk (/venues/food-dashboard, /food-menu,
 * /food-settings, /food-orders, /food-coupons): the selected venue's Food
 * Dashboard, food menu, food settings, order board and food coupons — the Tamagui twins of the tools the Partners console, the Venues
 * console and mWeb mount from @duncit/venue-food, on the same @duncit/utils
 * documents, labels and @duncit/forms rules.
 */
export function VenueFoodDashboardScreen() {
  const { t } = useTranslation();
  return (
    <FoodDeskFrame
      title={t('mweb.studioOptions.foodDashboard')}
      testID="venue-food-dashboard-screen"
      noFoodMessage={t('venueFoodOwner.dashboard.noFood')}
    >
      {(venueId) => <VenueFoodDashboardBody venueId={venueId} />}
    </FoodDeskFrame>
  );
}

/** Shows for every venue: one that serves no food is pointed at Food Settings. */
export function VenueFoodMenuScreen() {
  const { t } = useTranslation();
  return (
    <FoodDeskFrame title={t('mweb.studioOptions.foodMenu')} testID="venue-food-menu-screen">
      {(venueId) => <VenueFoodMenuBody venueId={venueId} part="menu" />}
    </FoodDeskFrame>
  );
}

/** Food Settings is where food is switched on, so it shows for every venue — no "no food" stop. */
export function VenueFoodSettingsScreen() {
  const { t } = useTranslation();
  return (
    <FoodDeskFrame title={t('mweb.studioOptions.foodSettings')} testID="venue-food-settings-screen">
      {(venueId) => <VenueFoodMenuBody venueId={venueId} part="settings" />}
    </FoodDeskFrame>
  );
}

export function VenueFoodOrdersScreen() {
  const { t } = useTranslation();
  return (
    <FoodDeskFrame
      title={t('mweb.studioOptions.foodOrders')}
      testID="venue-food-orders-screen"
      noFoodMessage={t('venueFoodOwner.orders.noFood')}
    >
      {(venueId) => (
        <YStack gap={20}>
          <VenueFoodOrdersBody venueId={venueId} />
          <VenueKitchenScreensCard venueId={venueId} />
        </YStack>
      )}
    </FoodDeskFrame>
  );
}

export function VenueFoodCouponsScreen() {
  const { t } = useTranslation();
  return (
    <FoodDeskFrame
      title={t('mweb.studioOptions.foodCoupons')}
      testID="venue-food-coupons-screen"
      noFoodMessage={t('venueFoodOwner.coupons.noFood')}
    >
      {(venueId) => <VenueFoodCouponsBody venueId={venueId} />}
    </FoodDeskFrame>
  );
}
