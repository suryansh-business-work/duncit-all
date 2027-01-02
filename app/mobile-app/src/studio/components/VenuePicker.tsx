import { useState } from 'react';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { MaterialIcons } from '@expo/vector-icons';
import { Spinner, Text, XStack, YStack } from 'tamagui';
import { PRESS_STYLE } from '@duncit/buttons-native';
import { venueLabel } from '@duncit/utils';

import { spacing } from '@duncit/auth-tokens';
import { useMyVenues } from '@/hooks/useMyVenues';
import { useThemeColors } from '@/hooks/useThemeColors';
import type { RootStackParamList } from '@/navigation/types';
import { useStudioCopy } from '@/studio/i18n/useStudioCopy';

import { VenuePickerSheet } from './VenuePickerSheet';

/**
 * The venue switch at the top of Venue Studio. It writes the member app's own
 * selected-venue store, so every Studio screen — the dashboard, settings,
 * pods, food, earnings — opens on the venue picked here, and the pick is
 * remembered across launches. Its dropdown also holds "Add a venue".
 */
export function VenuePicker() {
  const { t } = useStudioCopy();
  const { muted, accent } = useThemeColors();
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const { venues, venue, venueId, selectVenue, isLoading } = useMyVenues();
  const [open, setOpen] = useState(false);

  const name = venueLabel(venue, t('mweb.venueManagePage.untitledVenue'));
  const pick = (id: string) => {
    setOpen(false);
    selectVenue(id);
  };
  const addVenue = () => {
    setOpen(false);
    navigation.navigate('RegisterVenue');
  };

  return (
    <>
      <XStack
        testID="venue-picker"
        role="button"
        aria-label={t('studioApp.picker.current', { vars: { name } })}
        aria-expanded={open}
        tabIndex={0}
        onPress={() => setOpen(true)}
        pressStyle={PRESS_STYLE.surface}
        flex={1}
        alignItems="center"
        gap={spacing.sm}
        paddingLeft={spacing.sm}
        paddingRight={12}
        paddingVertical={spacing.sm}
        borderRadius={999}
        borderWidth={1}
        borderColor="$cardBorder"
        backgroundColor="$surface"
      >
        <YStack
          width={32}
          height={32}
          borderRadius={999}
          backgroundColor="$soft"
          alignItems="center"
          justifyContent="center"
        >
          <MaterialIcons name="store" size={18} color={accent} />
        </YStack>
        {isLoading && !venue ? (
          <Spinner testID="venue-picker-loading" size="small" color="$primary" />
        ) : (
          <Text
            testID="venue-picker-name"
            flex={1}
            fontSize={15}
            fontWeight="600"
            color="$color"
            numberOfLines={1}
          >
            {name}
          </Text>
        )}
        <MaterialIcons name="expand-more" size={22} color={muted} />
      </XStack>
      <VenuePickerSheet
        open={open}
        venues={venues}
        venueId={venueId}
        onPick={pick}
        onAddVenue={addVenue}
        onClose={() => setOpen(false)}
      />
    </>
  );
}
