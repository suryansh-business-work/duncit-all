import { Linking } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { Spinner, Text, YStack } from 'tamagui';
import { partnerPortalUrl } from '@duncit/onboarding';
import { isFoodMenuEditable } from '@duncit/utils';

import { DuncitButton } from '@/components/DuncitButton';
import { SurfaceCard } from '@/components/SurfaceCard';
import { useFoodMenu } from '@/hooks/useFoodMenu';
import { useTranslation } from '@/hooks/useTranslation';
import type { RootStackParamList } from '@/navigation/types';
import { fireAndForget } from '@/utils/fire-and-forget';
import { FOOD_SETTINGS_PATH } from '../FoodDeskBits';
import { FoodMenuForm, type FoodScreenPart } from './FoodMenuForm';

/**
 * The selected venue's Food Menu or Food Settings: read with the menu's caps,
 * then that half of the form. A venue still on its way to approval edits its
 * food in the venue form, a Partner console page, which this links to; a venue
 * that serves no food has no menu yet, and is pointed at Food Settings.
 */
export function VenueFoodMenuBody({
  venueId,
  part,
}: Readonly<{ venueId: string; part: FoodScreenPart }>) {
  const { t } = useTranslation();
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const { venue, config, error, isLoading, refetch, replaceVenue } = useFoodMenu(venueId);

  if (isLoading && !venue) {
    return (
      <Spinner
        role="progressbar"
        aria-label={t('venueFoodOwner.common.loading')}
        color="$primary"
      />
    );
  }
  if (error || !venue || !config) {
    return (
      <SurfaceCard gap={12} testID="food-menu-load-error">
        <Text role="alert" fontSize={13} color="$danger">
          {error ?? t('venueFoodOwner.menu.loadFailed')}
        </Text>
        <DuncitButton
          testID="food-menu-retry"
          label={t('venueFoodOwner.common.retry')}
          variant="ghost"
          onPress={() => fireAndForget(refetch())}
        />
      </SurfaceCard>
    );
  }
  if (!isFoodMenuEditable(venue)) {
    return (
      <SurfaceCard gap={12} testID="food-menu-not-approved">
        <Text role="status" fontSize={14} color="$muted">
          {t('venueFoodOwner.menu.notApproved')}
        </Text>
        <DuncitButton
          testID="food-menu-edit-venue"
          label={t('venueFoodOwner.common.editVenue')}
          variant="ghost"
          onPress={() => fireAndForget(Linking.openURL(partnerPortalUrl(FOOD_SETTINGS_PATH)))}
        />
      </SurfaceCard>
    );
  }

  if (part === 'menu' && !venue.offers_food) {
    return (
      <SurfaceCard gap={12} testID="food-menu-food-off">
        <Text role="status" fontSize={14} color="$muted">
          {t('venueFoodOwner.menu.foodOff')}
        </Text>
        <DuncitButton
          testID="food-menu-open-settings"
          label={t('venueFoodOwner.menu.openFoodSettings')}
          variant="ghost"
          onPress={() => navigation.navigate('VenueFoodSettings')}
        />
      </SurfaceCard>
    );
  }

  return (
    <YStack>
      <FoodMenuForm
        key={venue.id}
        venue={venue}
        config={config}
        part={part}
        onSaved={replaceVenue}
      />
    </YStack>
  );
}
