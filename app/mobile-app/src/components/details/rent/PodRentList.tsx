import { Text, XStack, YStack } from 'tamagui';
import { podRentalList, rentalMoney } from '@duncit/utils';

import { RollingNumber } from '@/animations/RollingNumber';
import { NoticeCard } from '@/components/attendance/NoticeCard';
import { DuncitButton } from '@/components/DuncitButton';
import { useTranslation } from '@/hooks/useTranslation';
import type { PodRentals } from '@/hooks/usePodRentals';
import type { PodRentalPicks } from '@/stores/rental-picks.store';

import { RentalItemRow } from './RentalItemRow';

interface Props {
  rentals: PodRentals;
  picks: PodRentalPicks;
  seats: number;
  /** Show only the first few: the Pod Details card. The sheet shows them all. */
  limit?: number;
  /**
   * The viewer already holds this pod. Rentals only ride on a booking's own
   * checkout, and the server refuses a second one (ALREADY_BOOKED), so the rows
   * stay a listing with the picker greyed out and a note points to the venue.
   */
  joined?: boolean;
  /** The pod is over: what was rented out and for how much, and nothing to pick. */
  isExpired?: boolean;
}

/** What a guest can rent for this pod, with their picks and the running rental total. RN twin of mWeb's PodRentList. */
export function PodRentList({
  rentals,
  picks,
  seats,
  limit,
  joined = false,
  isExpired = false,
}: Readonly<Props>) {
  const { t } = useTranslation();
  const { catalogue, failed, refetch } = rentals;
  if (failed && !catalogue) {
    return (
      <YStack gap={8} testID="pod-rent-error">
        <Text fontSize={13.5} color="$muted">
          {t('venueRentals.guest.loadError')}
        </Text>
        <DuncitButton
          label={t('venueRentals.guest.retry')}
          variant="outline"
          size="sm"
          onPress={() => {
            refetch().catch(() => undefined);
          }}
        />
      </YStack>
    );
  }
  if (!catalogue || catalogue.items.length === 0) {
    return (
      <Text fontSize={13.5} color="$muted" testID="pod-rent-empty">
        {t('venueRentals.guest.none')}
      </Text>
    );
  }
  const cutoffHours = rentals.settings?.booking_cutoff_hours;
  const { rows, closedKey, totals } = podRentalList(catalogue, {
    picks: picks.picks,
    seats,
    limit,
    joined,
    isExpired,
    cutoffHours,
  });
  return (
    <YStack gap={8} testID="pod-rent-list">
      {closedKey ? (
        <Text fontSize={12.5} color="$muted" testID="pod-rent-closed">
          {t(closedKey, { vars: { hours: cutoffHours ?? 0 } })}
        </Text>
      ) : null}
      {rows.map((row) => (
        <RentalItemRow
          key={row.item.id}
          {...row}
          catalogue={catalogue}
          onQuantity={picks.setQuantity}
        />
      ))}
      {totals.count > 0 ? (
        <YStack gap={2} testID="pod-rent-total">
          <SummaryRow
            label={t('venueRentals.guest.rentSubtotal')}
            amount={rentalMoney(catalogue.currency_symbol, totals.rent)}
            testID="pod-rent-subtotal"
          />
          {totals.deposit > 0 ? (
            <SummaryRow
              label={t('venueRentals.guest.depositLine')}
              amount={rentalMoney(catalogue.currency_symbol, totals.deposit)}
              testID="pod-rent-deposit"
            />
          ) : null}
          <SummaryRow
            label={t('venueRentals.guest.total')}
            amount={rentalMoney(catalogue.currency_symbol, totals.total)}
            testID="pod-rent-grand-total"
            strong
          />
        </YStack>
      ) : null}
      {joined ? (
        <NoticeCard
          testID="pod-rent-joined"
          tone="note"
          title={t('venueRentals.guest.joinedNotice')}
        />
      ) : null}
    </YStack>
  );
}

function SummaryRow({
  label,
  amount,
  testID,
  strong = false,
}: Readonly<{ label: string; amount: string; testID: string; strong?: boolean }>) {
  return (
    <XStack justifyContent="space-between" alignItems="center" gap={8} testID={testID}>
      <Text
        flexShrink={1}
        fontSize={strong ? 13.5 : 12}
        fontWeight={strong ? '700' : '400'}
        color={strong ? '$color' : '$muted'}
      >
        {label}
      </Text>
      {strong ? (
        <RollingNumber
          value={amount}
          fontSize={15}
          lineHeight={20}
          fontWeight="700"
          color="$color"
        />
      ) : (
        <Text fontSize={12} fontWeight="600" color="$color">
          {amount}
        </Text>
      )}
    </XStack>
  );
}
