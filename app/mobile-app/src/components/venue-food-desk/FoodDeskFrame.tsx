import { Fragment, type ReactNode } from 'react';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { Text, YStack } from 'tamagui';
import { spacing } from '@duncit/auth-tokens';

import { DuncitButton } from '@/components/DuncitButton';
import { RefreshScrollView } from '@/components/PullToRefresh';
import { ScreenFooterProvider } from '@/components/ScreenFooter';
import { StackScreen } from '@/components/StackScreen';
import { SurfaceCard } from '@/components/SurfaceCard';
import { SelectedVenueBar } from '@/components/studio-options/SelectedVenueBar';
import { useFoodDeskVenues } from '@/hooks/useFoodDesk';
import { useTranslation } from '@/hooks/useTranslation';
import type { RootStackParamList } from '@/navigation/types';

interface Props {
  title: string;
  testID: string;
  /**
   * What the venue misses while food is off — the screen's own sentence. Left
   * out, the tool shows for every venue (the Food Menu, and Food Settings, where
   * food is switched on).
   */
  noFoodMessage?: string;
  /** The screen's tool for the selected food-serving venue. */
  children: (venueId: string) => ReactNode;
  /** What the screen is for, behind an ⓘ beside the title. */
  info?: string;
}

/**
 * The frame of the four food desk screens — Dashboard, Food Menu, Food Orders,
 * Food Coupons: the venue picked at the top (remembered for every venue screen),
 * then the tool for it. A venue that serves no food has nothing here; it gets
 * the way to Food Settings, where food is switched on. The native twin of the
 * pages @duncit/venue-food draws on the web.
 */
export function FoodDeskFrame({ title, testID, noFoodMessage, children, info }: Readonly<Props>) {
  const { t } = useTranslation();
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const { venues, venue, selectVenue, isLoading, error } = useFoodDeskVenues();
  const shown = venue && (venue.offers_food || noFoodMessage === undefined) ? venue : null;

  return (
    <StackScreen title={title} testID={testID} info={info}>
      <ScreenFooterProvider>
        <RefreshScrollView
          showsVerticalScrollIndicator={false}
          contentContainerStyle={{
            padding: 16,
            paddingHorizontal: spacing.screen,
            paddingBottom: 48,
          }}
        >
          <YStack gap={spacing.sectionGap}>
            <SelectedVenueBar
              venues={venues}
              venue={venue}
              onSelect={selectVenue}
              isLoading={isLoading}
              error={error}
            />
            {venue && !shown ? (
              <SurfaceCard testID={`${testID}-no-food`} gap={12}>
                <Text role="status" fontSize={14} color="$muted">
                  {noFoodMessage}
                </Text>
                <DuncitButton
                  testID={`${testID}-open-settings`}
                  label={t('venueFoodOwner.menu.openFoodSettings')}
                  variant="ghost"
                  onPress={() => navigation.navigate('VenueFoodSettings')}
                />
              </SurfaceCard>
            ) : null}
            {shown ? <Fragment key={shown.id}>{children(shown.id)}</Fragment> : null}
          </YStack>
        </RefreshScrollView>
      </ScreenFooterProvider>
    </StackScreen>
  );
}
