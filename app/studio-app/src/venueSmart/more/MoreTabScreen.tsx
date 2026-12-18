import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { MaterialIcons } from '@expo/vector-icons';
import { Text, XStack, YStack } from 'tamagui';
import { PRESS_STYLE } from '@duncit/buttons-native';

import { SurfaceCard } from '@/components/SurfaceCard';
import { useThemeColors } from '@/hooks/useThemeColors';
import { StudioTabScreen } from '@studio/components/StudioTabScreen';
import { useStudioCopy } from '@studio/i18n/useStudioCopy';
import type { StudioStackParamList } from '@studio/navigation/StudioStackParamList';
import { useVenueDevice } from '@studio/venueSmart/device/deviceSession.store';

import { useVenueSmartFlags } from '@/venueSmart/shared/useVenueSmartFlags';
import { moreRowsFor, type MoreRow } from './moreRows';

/**
 * Venue Smart's More tab: one plain list. The switched-on settings (cameras,
 * phones and tablets, reports, POS settings), then all of Venue Studio's
 * options and the account, which Venue Smart's tabs no longer show (an
 * owner's only: a paired manager device has no account).
 */
export function MoreTabScreen() {
  const { t } = useStudioCopy();
  const { accent, muted } = useThemeColors();
  const navigation = useNavigation<NativeStackNavigationProp<StudioStackParamList>>();
  const rows = moreRowsFor(useVenueSmartFlags(), useVenueDevice() !== null);

  const open = (row: MoreRow) => {
    if ('tab' in row.target) navigation.navigate('Home', { screen: row.target.tab });
    else navigation.navigate(row.target.stack);
  };

  return (
    <StudioTabScreen testID="venue-smart-more-screen">
      <Text role="heading" fontSize={24} fontWeight="700" color="$color">
        {t('venueSmart.more.heading')}
      </Text>
      <SurfaceCard>
        <YStack>
          {rows.map((row) => (
            <XStack
              key={row.key}
              testID={`venue-smart-more-${row.key}`}
              role="button"
              aria-label={t(row.labelKey)}
              tabIndex={0}
              onPress={() => open(row)}
              pressStyle={PRESS_STYLE.row}
              alignItems="center"
              gap={14}
              paddingVertical={14}
            >
              <MaterialIcons name={row.icon} size={22} color={accent} />
              <YStack flex={1} gap={2}>
                <Text fontSize={15} fontWeight="600" color="$color">
                  {t(row.labelKey)}
                </Text>
                <Text fontSize={13} color="$muted">
                  {t(row.hintKey)}
                </Text>
              </YStack>
              <MaterialIcons name="chevron-right" size={20} color={muted} />
            </XStack>
          ))}
        </YStack>
      </SurfaceCard>
    </StudioTabScreen>
  );
}
