import { useState } from 'react';
import { MaterialIcons } from '@expo/vector-icons';
import { Text, XStack } from 'tamagui';
import { PRESS_STYLE } from '@duncit/buttons-native';
import { clubCityName } from '@duncit/utils';

import { LocationDialog } from '@/components/LocationDialog';
import { useLocations } from '@/hooks/useLocations';
import { useThemeColors } from '@/hooks/useThemeColors';
import { useTranslation } from '@/hooks/useTranslation';

interface Props {
  /** The picked city id, '' for every city. */
  locationId: string;
  onChange: (locationId: string | null) => void;
}

/** The board's city, as a chip inside the search bar. mWeb twin: GigCityPill. */
export function GigCityPill({ locationId, onChange }: Readonly<Props>) {
  const { t } = useTranslation();
  const { locations } = useLocations();
  const { color, muted } = useThemeColors();
  const [open, setOpen] = useState(false);
  // A city the list no longer offers (switched off since) reads as "All cities".
  const city = locations.find((item) => item.id === locationId);
  const name = city ? clubCityName(city) : t('gigJobs.board.allCities');

  return (
    <XStack alignItems="center" gap={4} flexShrink={1} maxWidth="55%">
      <XStack
        testID="gig-filter-city"
        role="button"
        tabIndex={0}
        aria-label={t('gigJobs.form.cityAria', { vars: { city: name } })}
        onPress={() => setOpen(true)}
        hitSlop={2}
        minHeight={40}
        flexShrink={1}
        alignItems="center"
        gap={4}
        paddingHorizontal={10}
        borderRadius={999}
        backgroundColor="$soft"
        pressStyle={PRESS_STYLE.control}
      >
        <MaterialIcons name="place" size={16} color={color} />
        <Text fontSize={13} fontWeight="700" color="$color" numberOfLines={1} flexShrink={1}>
          {name}
        </Text>
        <MaterialIcons name="keyboard-arrow-down" size={18} color={muted} />
      </XStack>
      {city ? (
        <XStack
          testID="gig-filter-city-clear"
          role="button"
          tabIndex={0}
          aria-label={t('gigJobs.board.allCities')}
          onPress={() => onChange(null)}
          hitSlop={6}
          width={32}
          height={40}
          alignItems="center"
          justifyContent="center"
          pressStyle={PRESS_STYLE.control}
        >
          <MaterialIcons name="close" size={18} color={muted} />
        </XStack>
      ) : null}
      <LocationDialog
        open={open}
        onClose={() => setOpen(false)}
        onApply={(picked) => onChange(picked.id)}
        initialLocationId={locationId}
      />
    </XStack>
  );
}
