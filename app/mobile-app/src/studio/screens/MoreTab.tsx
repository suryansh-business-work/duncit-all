import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { MaterialIcons } from '@expo/vector-icons';
import { Text, XStack, YStack } from 'tamagui';
import { PRESS_STYLE } from '@duncit/buttons-native';
import { studioMoreRows, type StudioMoreRow } from '@duncit/utils';
import { spacing } from '@duncit/auth-tokens';

import { RiseItem } from '@/animations/RiseItem';
import { SurfaceCard } from '@/components/SurfaceCard';
import { useThemeColors } from '@/hooks/useThemeColors';
import { IconDisc } from '@/studio/components/IconDisc';
import { useStudioCopy } from '@/studio/i18n/useStudioCopy';
import type { RootStackParamList } from '@/navigation/types';

import { useVenueSmartFlags } from '@/venueSmart/shared/useVenueSmartFlags';

interface Props {
  /** Opens one of the tabs More holds (Studio, Account). */
  onTab: (tab: 'StudioTab' | 'AccountTab') => void;
  /** On a paired venue device, which has no account. */
  device?: boolean;
}

/**
 * Venue Smart's More tab: one plain list. The switched-on settings (cameras,
 * phones and tablets, reports, POS settings), then all of Venue Studio's
 * options and the account, which Venue Smart's tabs no longer show (an
 * owner's only: a paired manager device has no account).
 */
export function MoreTab({ onTab, device = false }: Readonly<Props>) {
  const { t } = useStudioCopy();
  const { muted } = useThemeColors();
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const rows = studioMoreRows(useVenueSmartFlags(), device);

  const open = (row: StudioMoreRow) => {
    if ('tab' in row.target) onTab(row.target.tab);
    else navigation.navigate(row.target.stack);
  };

  return (
    <>
      <Text role="heading" fontSize={24} fontWeight="700" color="$color">
        {t('venueSmart.more.heading')}
      </Text>
      <SurfaceCard paddingVertical={8}>
        <YStack>
          {rows.map((row, index) => (
            <RiseItem key={row.key} index={index}>
              <XStack
                testID={`venue-smart-more-${row.key}`}
                role="button"
                aria-label={t(row.labelKey)}
                tabIndex={0}
                onPress={() => open(row)}
                pressStyle={PRESS_STYLE.row}
                alignItems="center"
                gap={16}
                minHeight={68}
                paddingVertical={12}
                borderTopWidth={index === 0 ? 0 : 1}
                borderColor="$borderColor"
              >
                <IconDisc name={row.icon} />
                <YStack flex={1} gap={spacing.xs}>
                  <Text fontSize={15} fontWeight="600" color="$color">
                    {t(row.labelKey)}
                  </Text>
                  <Text fontSize={13} color="$muted">
                    {t(row.hintKey)}
                  </Text>
                </YStack>
                <MaterialIcons name="chevron-right" size={20} color={muted} />
              </XStack>
            </RiseItem>
          ))}
        </YStack>
      </SurfaceCard>
    </>
  );
}
