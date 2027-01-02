import { MaterialIcons } from '@expo/vector-icons';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { Text, XStack, YStack } from 'tamagui';
import { PRESS_STYLE } from '@duncit/buttons-native';
import { canMarkRental, formatMoney, rentalStatusKey, type FulfilmentTone } from '@duncit/utils';

import { ToneChip } from '@/components/brand-orders/ToneChip';
import { DuncitButton } from '@/components/DuncitButton';
import { RentalUnitsLine } from '@/components/rentals/RentalUnitsLine';
import { SurfaceCard } from '@/components/SurfaceCard';
import type { DeskBooking } from '@/hooks/useVenueRentalDesk';
import { useThemeColors } from '@/hooks/useThemeColors';
import { useTranslation } from '@/hooks/useTranslation';
import type { RootStackParamList } from '@/navigation/types';
import { formatDateTime } from '@/utils/date-format';

import { RentalRefundChip } from './detail/RentalRefundChip';

/** How the rental closed (or that it is still out), in the colours of the web chip.
 * A status this build does not know reads as still booked, as its label does. */
const STATUS_TONE: Readonly<Record<string, FulfilmentTone>> = {
  BOOKED: 'moving',
  UNAVAILABLE: 'pending',
  CANCELLED: 'neutral',
  RELEASED: 'neutral',
  RETURNED: 'done',
  DAMAGED: 'failed',
};

/** One rental on the venue's desk: how it stands, and marking or opening it. */
export function RentalBookingCard({
  row,
  onMark,
}: Readonly<{ row: DeskBooking; onMark: (row: DeskBooking) => void }>) {
  const { t } = useTranslation();
  const { onPrimary } = useThemeColors();
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const open = () => navigation.navigate('VenueRentalBookingDetail', { id: row.id });
  const markable = canMarkRental(row);
  const openLabel = t(markable ? 'venueRentals.table.openShort' : 'venueRentals.table.openRental');
  return (
    <SurfaceCard gap={4} testID={`venue-rental-${row.id}`}>
      {/* The rental's own page; Mark stays a separate control below, never nested in it. */}
      <YStack
        gap={4}
        role="button"
        aria-label={t('venueRentals.table.open', { vars: { name: row.name } })}
        tabIndex={0}
        pressStyle={PRESS_STYLE.row}
        testID={`venue-rental-${row.id}-open`}
        onPress={open}
      >
        <XStack justifyContent="space-between" gap={8}>
          <Text flex={1} fontSize={14.5} fontWeight="700" color="$color" numberOfLines={1}>
            {row.name}
          </Text>
          <ToneChip
            label={t(rentalStatusKey(row.status))}
            tone={STATUS_TONE[row.status] ?? 'moving'}
            testID={`venue-rental-${row.id}-status`}
          />
        </XStack>
        <Text fontSize={12.5} color="$muted" numberOfLines={1}>
          {[row.pod_title, row.guest_name, formatDateTime(row.created_at)]
            .filter(Boolean)
            .join(' · ')}
        </Text>
        <RentalUnitsLine row={row} />
        <RentalRefundChip row={row} testID={`venue-rental-${row.id}-refund`} />
      </YStack>
      {row.deposit_at_venue > 0 ? (
        <Text fontSize={12.5} color="$muted" testID={`venue-rental-${row.id}-deposit-back`}>
          {`${t('venueRentals.table.depositAtVenue')}: ${formatMoney(row.deposit_at_venue, { symbol: row.currency_symbol })}`}
        </Text>
      ) : null}
      <XStack marginTop={8} gap={8}>
        {markable ? (
          <YStack flex={1}>
            <DuncitButton
              testID={`venue-rental-${row.id}-mark`}
              label={t('venueRentals.mark.action')}
              accessibilityLabel={t('venueRentals.mark.title', { vars: { name: row.name } })}
              fullWidth
              icon={<MaterialIcons name="check-circle-outline" size={18} color={onPrimary} />}
              onPress={() => onMark(row)}
            />
          </YStack>
        ) : null}
        <YStack flex={1}>
          <DuncitButton
            testID={`venue-rental-${row.id}-page`}
            label={openLabel}
            accessibilityLabel={`${openLabel}, ${row.name}`}
            variant="outline"
            tone="neutral"
            fullWidth
            onPress={open}
          />
        </YStack>
      </XStack>
    </SurfaceCard>
  );
}
