import { MaterialIcons } from '@expo/vector-icons';
import { Text, XStack } from 'tamagui';

import { useLocations } from '@/hooks/useLocations';
import { useThemeColors } from '@/hooks/useThemeColors';
import { useTranslation } from '@/hooks/useTranslation';
import { PRESS_STYLE } from '@duncit/buttons-native';

interface Props {
  onOpen: () => void;
  /** Home: no pill behind it, one size up. */
  flat?: boolean;
}

/** The location pill — coral pin + "City · Zone" + chevron — that opens the
 * location picker. Every studio mode renders it — a host, venue owner or club
 * admin browses the same city list a user does, so the switcher is never
 * hidden behind a role. The Tamagui twin of mWeb's HeaderLocationRow. */
export function HeaderLocationRow({ onOpen, flat = false }: Readonly<Props>) {
  const { t } = useTranslation();
  const { cityLabel, zoneName } = useLocations();
  const { accent, muted } = useThemeColors();
  const city = cityLabel || 'Select city';
  const label = zoneName ? `${city} · ${zoneName}` : city;

  return (
    <XStack
      testID="header-location"
      role="button"
      aria-label={t('mweb.common.selectLocation')}
      // The city on the pill is read after the name, so the button still says
      // where you are, not only what it does.
      accessibilityHint={label}
      tabIndex={0}
      hitSlop={2}
      onPress={onOpen}
      alignItems="center"
      gap={6}
      height={40}
      paddingHorizontal={flat ? 0 : 12}
      // The pin glyph has air inside its box: pull it back so its ink sits on the gutter.
      marginLeft={flat ? -4 : 0}
      minWidth={0}
      flexShrink={1}
      borderRadius={999}
      backgroundColor={flat ? 'transparent' : '$surface'}
      borderWidth={flat ? 0 : 1}
      borderColor="$cardBorder"
      pressStyle={PRESS_STYLE.surface}
    >
      <MaterialIcons name="location-on" size={flat ? 22 : 18} color={accent} />
      <Text
        flexShrink={1}
        fontSize={flat ? 16 : 13}
        fontWeight="600"
        color="$color"
        numberOfLines={1}
      >
        {label}
      </Text>
      <MaterialIcons name="keyboard-arrow-down" size={18} color={muted} />
    </XStack>
  );
}
