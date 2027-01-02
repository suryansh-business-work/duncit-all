import { StyleSheet } from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';
import { ScrollView, Text, XStack, YStack } from 'tamagui';

import { AppImage } from '@/components/AppImage';
import { MediaScrim } from '@/components/MediaScrim';
import { useThemeColors } from '@/hooks/useThemeColors';
import { useTranslation } from '@/hooks/useTranslation';
import type { LocationItem } from '@/stores/location.store';
import { clubCountLabel } from '@/utils/location-tree';
import { radii } from '@duncit/auth-tokens';
import { PRESS_STYLE } from '@duncit/buttons-native';
import { showsWaitlist } from '@duncit/utils';

import { SectionLabel } from './SectionLabel';

interface Props {
  cities: LocationItem[];
  draftId: string;
  onPick: (loc: LocationItem) => void;
}

/** A city tile: the city's photo under a scrim (or a surface tile with a
 * coral city glyph when it has none), the name and its club count — or, for a
 * city not launched yet, a "Coming soon" badge and how many people are waiting;
 * the chosen one is ringed with a check. mWeb twin: app-header/LocationCityCard. */
function CityTile({
  loc,
  active,
  onPress,
}: Readonly<{ loc: LocationItem; active: boolean; onPress: () => void }>) {
  const { primary, accent } = useThemeColors();
  const { t } = useTranslation();
  const photo = loc.location_image;
  const ink = photo ? 'white' : '$color';
  const waitlist = showsWaitlist(loc);
  const caption = waitlist
    ? t('mweb.cityLaunch.peopleIn', { count: loc.subscriber_count })
    : clubCountLabel(loc.active_club_count);

  return (
    <YStack
      testID={`location-${loc.id}`}
      // One city out of the rail: a radio whose checked state reaches a native
      // screen reader, with its club count read after the name.
      role="radio"
      aria-label={loc.location_name}
      aria-checked={active}
      accessibilityHint={caption}
      tabIndex={0}
      onPress={onPress}
      width={132}
      height={124}
      justifyContent="flex-end"
      borderRadius={radii.xs}
      borderWidth={2}
      borderColor={active ? '$primary' : 'transparent'}
      backgroundColor="$surface"
      overflow="hidden"
      pressStyle={PRESS_STYLE.surface}
    >
      {photo ? (
        <AppImage source={{ uri: photo }} style={StyleSheet.absoluteFill} resizeMode="cover" />
      ) : null}
      {photo ? null : (
        <YStack position="absolute" top={10} left={10}>
          <MaterialIcons name="location-city" size={24} color={accent} />
        </YStack>
      )}
      {active ? (
        <YStack position="absolute" top={8} right={8} borderRadius={999} backgroundColor="$surface">
          <MaterialIcons name="check-circle" size={20} color={primary} />
        </YStack>
      ) : null}
      {/* Above the absolute photo: web paints positioned nodes last. */}
      <YStack zIndex={1} padding={10} paddingTop={photo ? 0 : 10}>
        {photo ? <MediaScrim /> : null}
        {/* Above the name rather than in a corner, so the badge has the tile's
          whole width and never runs under the check. */}
        {waitlist ? (
          <XStack
            testID="city-tile-coming-soon"
            alignSelf="flex-start"
            maxWidth="100%"
            minHeight={20}
            marginBottom={6}
            alignItems="center"
            paddingHorizontal={8}
            borderRadius={999}
            backgroundColor="$primary"
          >
            <Text fontSize={11} fontWeight="600" color="$onPrimary" numberOfLines={1}>
              {t('mweb.cityLaunch.comingSoon')}
            </Text>
          </XStack>
        ) : null}
        <Text fontSize={14} fontWeight="600" color={ink} numberOfLines={1}>
          {loc.location_name}
        </Text>
        <Text
          testID={waitlist ? 'city-tile-people-in' : undefined}
          fontSize={12}
          fontWeight="500"
          color={ink}
          opacity={photo ? 1 : 0.9}
          numberOfLines={1}
        >
          {caption}
        </Text>
      </YStack>
    </YStack>
  );
}

export function CityList({ cities, draftId, onPick }: Readonly<Props>) {
  const { t } = useTranslation();
  return (
    <YStack gap={8}>
      <SectionLabel>CITY</SectionLabel>
      {cities.length === 0 ? (
        <Text fontSize={13} color="$muted">
          No cities here yet.
        </Text>
      ) : (
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
        >
          <XStack
            testID="city-options"
            role="radiogroup"
            aria-label={t('mweb.common.city')}
            gap={8}
            paddingRight={8}
          >
            {cities.map((loc) => (
              <CityTile
                key={loc.id}
                loc={loc}
                active={draftId === loc.id}
                onPress={() => onPick(loc)}
              />
            ))}
          </XStack>
        </ScrollView>
      )}
    </YStack>
  );
}
