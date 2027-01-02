import { Box, Link, Stack, Typography } from '@mui/material';
import LocationOnIcon from '@mui/icons-material/LocationOn';
import { ambientDateFormatter } from '@duncit/app-settings';
import { layout, spacing } from '@duncit/auth-tokens';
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

function Fact({ label, value, grow, testId }: Readonly<{ label: string; value: string; grow: number; testId?: string }>) {
  return (
    <Box data-testid={testId} sx={{ flexGrow: grow }}>
      <Typography sx={{ fontSize: 13, color: 'text.secondary' }}>{label}</Typography>
      <Typography sx={{ fontSize: 15, fontWeight: 700, whiteSpace: 'nowrap' }}>{value}</Typography>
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
      {/* Four across when they fit; a narrow screen or a large font moves the
          last ones down rather than breaking a price over two lines. */}
      <Box
        sx={{
          display: 'flex',
          flexWrap: 'wrap',
          gap: `${spacing.sm}px`,
          mt: '14px',
        }}
      >
        <Fact
          grow={1.2}
          testId="ph-summary-date"
          label={t('mweb.podHistory.dateLabel')}
          value={when ? formatter.formatPattern(when, 'EEE, d MMM') : dateText}
        />
        <Fact grow={1} label={t('mweb.podHistory.timeLabel')} value={when ? formatTime(when) : '—'} />
        <Fact grow={0.7} label={t('mweb.podHistory.seatsLabel')} value={String(item.seats ?? 1)} />
        {payment ? (
          <Fact
            grow={0.8}
            testId="ph-summary-price"
            label={t('mweb.podHistory.paidLabel')}
            value={formatMoney(payment.total, {
              symbol: payment.currency_symbol,
            })}
          />
        ) : (
          <Fact grow={0.8} testId="ph-summary-price" label={t('mweb.podHistory.priceLabel')} value={priceCaption} />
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
              sx={{
                display: 'inline-flex',
                alignItems: 'center',
                minHeight: layout.touchTargetIos,
                fontWeight: 700,
                fontSize: 14,
              }}
            >
              {t('mweb.podHistory.mapLink')}
            </Link>
          )}
        </Stack>
      )}
    </>
  );
}
