import { Box, Link, Stack, Typography } from '@mui/material';
import LocationOnIcon from '@mui/icons-material/LocationOn';
import { ambientDateFormatter } from '@duncit/app-settings';
import { spacing } from '@duncit/auth-tokens';
import { formatMoney, mapDirectionsUrl } from '@duncit/utils';
import { useDateFormat } from '../../../utils/dateFormat';
import { useTranslation } from '../../../i18n/useTranslation';
import type { BookingPayment, BookingTicket, PodHistoryItem } from '../queries';

interface Props {
  item: PodHistoryItem;
  ticket: BookingTicket | null;
  payment: BookingPayment | null;
  /** Said in place of the date when the pod has none. */
  dateText: string;
  /** What the pod costs, for a booking with no recorded payment. */
  priceCaption: string;
  /** A pod that has happened is told in one line. */
  past: boolean;
}

function Fact({ label, value, testId }: Readonly<{ label: string; value: string; testId?: string }>) {
  return (
    <Box data-testid={testId}>
      <Typography sx={{ fontSize: 13, color: 'text.secondary' }}>{label}</Typography>
      <Typography sx={{ fontSize: 15, fontWeight: 700 }}>{value}</Typography>
    </Box>
  );
}

/** Date, time, seats and money in a row, then the venue with its map. */
export default function BookingFacts({ item, ticket, payment, dateText, priceCaption, past }: Readonly<Props>) {
  const { t } = useTranslation();
  const { formatTime } = useDateFormat();
  const when = item.pod?.pod_date_time;
  const formatter = ambientDateFormatter();
  const place = [ticket?.venue_name, item.pod?.locality || item.pod?.zone_name].filter(Boolean).join(', ');
  const destination = [ticket?.venue_name, ticket?.venue_address].filter(Boolean).join(', ');

  if (past) {
    const day = when ? `${formatter.formatPattern(when, 'EEE, d MMM')}, ${formatTime(when)}` : dateText;
    const seats = (item.seats ?? 1) > 1 ? t('mweb.podHistory.seatsChip', { vars: { count: item.seats } }) : '';
    // With no recorded payment there is no payment card below, so the price is said here.
    const price = payment ? '' : priceCaption;
    return (
      <Typography data-testid="ph-summary-date" sx={{ fontSize: 14, color: 'text.secondary', mt: `${spacing.xs}px` }}>
        {[day, place, seats, price].filter(Boolean).join(' · ')}
      </Typography>
    );
  }

  return (
    <>
      <Box
        sx={{
          display: 'grid',
          gridTemplateColumns: '1.2fr 1fr 0.7fr 0.8fr',
          gap: `${spacing.sm}px`,
          mt: '14px',
        }}
      >
        <Fact
          testId="ph-summary-date"
          label={t('mweb.podHistory.dateLabel')}
          value={when ? formatter.formatPattern(when, 'EEE, d MMM') : dateText}
        />
        <Fact label={t('mweb.podHistory.timeLabel')} value={when ? formatTime(when) : '—'} />
        <Fact label={t('mweb.podHistory.seatsLabel')} value={String(item.seats ?? 1)} />
        {payment ? (
          <Fact
            testId="ph-summary-price"
            label={t('mweb.podHistory.paidLabel')}
            value={formatMoney(payment.total, {
              symbol: payment.currency_symbol,
            })}
          />
        ) : (
          <Fact testId="ph-summary-price" label={t('mweb.podHistory.priceLabel')} value={priceCaption} />
        )}
      </Box>
      {place && (
        <Stack
          direction="row"
          data-testid="ph-venue"
          sx={{
            gap: `${spacing.md}px`,
            alignItems: 'center',
            mt: `${spacing.lg}px`,
          }}
        >
          <LocationOnIcon sx={{ color: 'primary.main', fontSize: 22 }} />
          <Typography sx={{ flex: 1, minWidth: 0, fontSize: 15 }}>{place}</Typography>
          {destination && (
            <Link
              href={mapDirectionsUrl(destination)}
              target="_blank"
              rel="noopener noreferrer"
              underline="none"
              data-testid="ph-map"
              sx={{ fontWeight: 700, fontSize: 14, minHeight: 24 }}
            >
              {t('mweb.podHistory.mapLink')}
            </Link>
          )}
        </Stack>
      )}
    </>
  );
}
