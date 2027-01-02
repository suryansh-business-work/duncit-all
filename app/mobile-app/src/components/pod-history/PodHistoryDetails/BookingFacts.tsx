import { Linking } from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';
import { Text, XStack, YStack } from 'tamagui';
import { spacing } from '@duncit/auth-tokens';
import { formatMoney, mapDirectionsUrl } from '@duncit/utils';

import type { BookingPayment, BookingTicket } from '@/hooks/useBookingFacts';
import { useThemeColors } from '@/hooks/useThemeColors';
import { useTranslation } from '@/hooks/useTranslation';
import { appFormatter } from '@/utils/app-formatter';
import { formatTime } from '@/utils/date-format';
import { fireAndForget } from '@/utils/fire-and-forget';
import type { PodMembership } from '@/utils/pod-history';

interface Props {
  item: PodMembership;
  ticket: BookingTicket | null;
  payment: BookingPayment | null;
  /** What the pod costs, for a booking with no recorded payment. */
  priceCaption: string;
  /** A pod that has happened is told in one line. */
  past: boolean;
}

function Fact({
  label,
  value,
  grow,
  testID,
}: Readonly<{ label: string; value: string; grow: number; testID?: string }>) {
  return (
    <YStack testID={testID} flexGrow={grow}>
      <Text fontSize={13} color="$muted">
        {label}
      </Text>
      <Text fontSize={15} fontWeight="700" color="$color">
        {value}
      </Text>
    </YStack>
  );
}

/** Date, time, seats and money in a row, then the venue with its map. mWeb
 * twin: BookingFacts. */
export function BookingFacts({ item, ticket, payment, priceCaption, past }: Readonly<Props>) {
  const { primary } = useThemeColors();
  const { t } = useTranslation();
  const when = item.pod?.pod_date_time;
  const formatter = appFormatter();
  const place = [ticket?.venue_name, item.pod?.locality || item.pod?.zone_name]
    .filter(Boolean)
    .join(', ');
  const destination = [ticket?.venue_name, ticket?.venue_address].filter(Boolean).join(', ');
  const noDate = t('mweb.podHistory.dateNotAvailable');

  if (past) {
    const day = when
      ? `${formatter.formatPattern(when, 'EEE, d MMM')}, ${formatTime(when)}`
      : noDate;
    const seats =
      (item.seats ?? 1) > 1 ? t('mweb.podHistory.seatsChip', { vars: { count: item.seats } }) : '';
    // With no recorded payment there is no payment card below, so the price is said here.
    const price = payment ? '' : priceCaption;
    return (
      <Text testID="ph-summary-date" fontSize={14} color="$muted" marginTop={spacing.xs}>
        {[day, place, seats, price].filter(Boolean).join(' · ')}
      </Text>
    );
  }

  return (
    <>
      {/* Four across when they fit; a narrow screen or a large font moves the
          last ones down rather than breaking a price over two lines. */}
      <XStack flexWrap="wrap" gap={spacing.sm} marginTop={12}>
        <Fact
          testID="ph-summary-date"
          grow={1.2}
          label={t('mweb.podHistory.dateLabel')}
          value={when ? formatter.formatPattern(when, 'EEE, d MMM') : noDate}
        />
        <Fact
          grow={1}
          label={t('mweb.podHistory.timeLabel')}
          value={when ? formatTime(when) : '—'}
        />
        <Fact grow={0.7} label={t('mweb.podHistory.seatsLabel')} value={String(item.seats ?? 1)} />
        <Fact
          testID="ph-summary-price"
          grow={0.8}
          label={payment ? t('mweb.podHistory.paidLabel') : t('mweb.podHistory.priceLabel')}
          value={
            payment ? formatMoney(payment.total, { symbol: payment.currency_symbol }) : priceCaption
          }
        />
      </XStack>
      {place ? (
        <XStack testID="ph-venue" gap={spacing.md} alignItems="center" marginTop={spacing.lg}>
          <MaterialIcons name="location-on" size={22} color={primary} />
          <Text flex={1} minWidth={0} fontSize={15} color="$color">
            {place}
          </Text>
          {destination ? (
            <Text
              testID="ph-map"
              role="link"
              aria-label={t('mweb.podHistory.mapLink')}
              hitSlop={12}
              onPress={() => fireAndForget(Linking.openURL(mapDirectionsUrl(destination)))}
              fontSize={14}
              fontWeight="700"
              color="$accent"
            >
              {t('mweb.podHistory.mapLink')}
            </Text>
          ) : null}
        </XStack>
      ) : null}
    </>
  );
}
