import { useState } from 'react';
import { Text, XStack, YStack } from 'tamagui';
import { formatMoney } from '@duncit/utils';

import { EmptyState } from '@/components/EmptyState';
import { SurfaceCard } from '@/components/SurfaceCard';
import { LoadErrorNotice } from '@/components/club-admin/LoadErrorNotice';
import {
  useVenueRentalBookings,
  type DeskBooking,
  type DeskStats,
} from '@/hooks/useVenueRentalDesk';
import { useTranslation } from '@/hooks/useTranslation';

import { MarkRentalSheet } from './MarkRentalSheet';
import { RentalBookingCard } from './RentalBookingCard';

const STAT_TILES: readonly {
  key: Exclude<keyof DeskStats, 'currency_symbol' | '__typename'>;
  money: boolean;
  labelKey: string;
}[] = [
  { key: 'bookings', money: false, labelKey: 'venueRentals.stats.bookings' },
  { key: 'open', money: false, labelKey: 'venueRentals.stats.open' },
  { key: 'rent_total', money: true, labelKey: 'venueRentals.stats.rentTotal' },
  { key: 'deposits_held', money: true, labelKey: 'venueRentals.stats.depositsHeld' },
  { key: 'earned', money: true, labelKey: 'venueRentals.stats.earned' },
  { key: 'paid_out', money: true, labelKey: 'venueRentals.stats.paidOut' },
];

/** The venue's rental numbers, as tiles. RN twin of @duncit/venue-rentals' VenueRentalStatsTiles. */
export function RentalStatsTiles({ stats }: Readonly<{ stats: DeskStats }>) {
  const { t } = useTranslation();
  return (
    <XStack flexWrap="wrap" gap={8} testID="venue-rental-stats">
      {STAT_TILES.map((tile) => (
        <SurfaceCard
          key={tile.key}
          flexBasis="47%"
          flexGrow={1}
          gap={4}
          testID={`venue-rental-stat-${tile.key}`}
        >
          <Text fontSize={12} color="$muted">
            {t(tile.labelKey)}
          </Text>
          <Text fontSize={18} fontWeight="800" color="$color">
            {tile.money
              ? formatMoney(stats[tile.key], { symbol: stats.currency_symbol })
              : String(stats[tile.key])}
          </Text>
        </SurfaceCard>
      ))}
    </XStack>
  );
}

interface Props {
  venueId: string;
  /** The dashboard shows the numbers over the list; the Bookings tab the list alone. */
  withStats: boolean;
}

/** The venue's recent rental bookings, each markable back or damaged, with its numbers. */
export function RentalBookingsPanel({ venueId, withStats }: Readonly<Props>) {
  const { t } = useTranslation();
  const { bookings, stats, depositRefundable, failed, refetch, mark } =
    useVenueRentalBookings(venueId);
  const [marking, setMarking] = useState<DeskBooking | null>(null);

  if (failed && !bookings) {
    return (
      <LoadErrorNotice
        testID="venue-rentals-error"
        message={t('venueRentals.items.loadFailed')}
        retryLabel={t('venueRentals.guest.retry')}
        onRetry={() => {
          refetch().catch(() => undefined);
        }}
      />
    );
  }
  return (
    <YStack gap={12}>
      {withStats && stats ? <RentalStatsTiles stats={stats} /> : null}
      {bookings?.length === 0 ? (
        <EmptyState
          icon="handshake"
          title={t('venueRentals.table.empty')}
          testID="venue-rentals-empty"
        />
      ) : null}
      {(bookings ?? []).map((row) => (
        <RentalBookingCard key={row.id} row={row} onMark={setMarking} />
      ))}
      <MarkRentalSheet
        booking={marking}
        depositRefundable={depositRefundable}
        onClose={() => setMarking(null)}
        onMark={mark}
      />
    </YStack>
  );
}
