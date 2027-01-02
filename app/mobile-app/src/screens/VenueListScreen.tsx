import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { MaterialIcons } from '@expo/vector-icons';
import { Spinner, Text, YStack } from 'tamagui';
import { spacing } from '@duncit/auth-tokens';

import { DuncitButton } from '@/components/DuncitButton';
import { RefreshScrollView } from '@/components/PullToRefresh';
import { StackScreen } from '@/components/StackScreen';
import { RowGroup } from '@/components/host-manage/RowGroup';
import { VenueListRow } from '@/components/studio-options/VenueListRow';
import { useMyVenues } from '@/hooks/useMyVenues';
import { useThemeColors } from '@/hooks/useThemeColors';
import { useTranslation } from '@/hooks/useTranslation';
import type { RootStackParamList } from '@/navigation/types';

/**
 * Venue Options → Your Venues (/venues/list): every venue the owner has, with
 * its city and status. Tapping one selects it for every venue screen and opens
 * the Venue dashboard on it; "Add a venue" and Edit open the venue form. mWeb twin: pages/venues/VenueListPage.
 */
export function VenueListScreen() {
  const { t } = useTranslation();
  const { onPrimary } = useThemeColors();
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const { venues, venueId, selectVenue, isLoading, error } = useMyVenues();

  const open = (id: string) => {
    selectVenue(id);
    navigation.navigate('VenueManage');
  };

  return (
    <StackScreen title={t('mweb.studioOptions.yourVenues')} testID="venue-list-screen">
      <RefreshScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{
          padding: 16,
          paddingHorizontal: spacing.screen,
          paddingBottom: 48,
        }}
      >
        <YStack gap={spacing.sectionGap}>
          <DuncitButton
            testID="venue-list-add"
            label={t('mweb.studioOptions.addVenue')}
            icon={<MaterialIcons name="add" size={18} color={onPrimary} />}
            onPress={() => navigation.navigate('VenueForm', { venueId: 'new' })}
          />
          {isLoading && venues.length === 0 ? (
            <Spinner
              testID="venue-list-loading"
              role="progressbar"
              aria-label={t('mweb.a11y.loading')}
              color="$primary"
            />
          ) : null}
          {error ? (
            <Text role="alert" testID="venue-list-error" fontSize={13} color="$danger">
              {error}
            </Text>
          ) : null}
          {!isLoading && !error && venues.length === 0 ? (
            <Text role="status" testID="venue-list-empty" fontSize={14} color="$muted">
              {t('mweb.studioOptions.noVenuesYet')}
            </Text>
          ) : null}
          {venues.length > 0 ? (
            <RowGroup testID="venue-list" rise>
              {venues.map((venue) => (
                <VenueListRow
                  key={venue.id}
                  venue={venue}
                  selected={venue.id === venueId}
                  onOpen={() => open(venue.id)}
                  onEdit={() => navigation.navigate('VenueForm', { venueId: venue.id })}
                />
              ))}
            </RowGroup>
          ) : null}
        </YStack>
      </RefreshScrollView>
    </StackScreen>
  );
}
