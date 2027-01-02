import { Box, Chip, Stack, Typography } from '@mui/material';
import { radii, spacing } from '@duncit/auth-tokens';
import { useTranslation } from '../../../i18n/useTranslation';
import { SURFACE_SX } from '../../../theme';
import PodHistoryCover from '../PodHistoryCover';
import { STATUS_CHIP } from '../statusChip';
import type { PodHistoryItem } from '../queries';

interface Props {
  item: PodHistoryItem;
  imageUrl: string | undefined;
  statusLabel: string;
  refundText: string;
  showRefundState: boolean;
  coinsRefunded: number;
  dateText: string;
  priceCaption: string;
}

/** The booking's photo with its status, then title, date, price and chips. */
export default function PodHistorySummaryCard({
  item,
  imageUrl,
  statusLabel,
  refundText,
  showRefundState,
  coinsRefunded,
  dateText,
  priceCaption,
}: Readonly<Props>) {
  const { t } = useTranslation();
  const pod = item.pod;
  const seats = item.seats ?? 1;
  return (
    /* The tour's first step. It lives here and not on the history LIST
        because the ticket and back-out controls only exist on this page — and
        a tour that resolves on the list would open there, one step long, and
        record itself as shown. */
    <Box
      data-tour="booking-summary"
      data-testid="ph-summary-card"
      sx={{ ...SURFACE_SX, borderRadius: `${radii.xl}px`, overflow: 'hidden' }}
    >
      {/* "Visited" once the pod has happened — "Joined" is a promise about
          something still ahead. */}
      <PodHistoryCover src={imageUrl} testId="ph-cover">
        <Chip size="small" color={STATUS_CHIP[item.status].color} label={statusLabel} data-testid="ph-status-chip" />
      </PodHistoryCover>
      <Stack spacing={0.5} sx={{ p: `${spacing.card}px` }}>
        <Typography component="h1" data-testid="ph-summary-title" sx={{ fontSize: 20, fontWeight: 700, lineHeight: 1.3 }}>
          {pod?.pod_title ?? t('mweb.podHistory.podDetailsTitle')}
        </Typography>
        <Typography variant="body2" data-testid="ph-summary-date" sx={{ color: 'text.secondary' }}>
          {dateText}
        </Typography>
        <Typography variant="body2" data-testid="ph-summary-price" sx={{ color: 'text.secondary' }}>
          {priceCaption}
        </Typography>
        {/* No refund state at all unless one is actually in play, and the word
            comes from the request rather than the booking — the booking's own
            copy is never written for a partial. */}
        {(showRefundState || coinsRefunded > 0 || seats > 1) && (
          <Stack direction="row" sx={{ flexWrap: 'wrap', gap: 1, pt: 0.5 }}>
            {showRefundState && (
              <Chip
                size="small"
                variant="outlined"
                label={t('mweb.podHistory.refundChip', { vars: { status: refundText } })}
                data-testid="ph-refund-chip"
              />
            )}
            {coinsRefunded > 0 && (
              <Chip
                size="small"
                variant="outlined"
                label={`${t('mweb.coin.refundCoins')}: ${coinsRefunded}`}
                data-testid="ph-coins-chip"
              />
            )}
            {seats > 1 && (
              <Chip
                size="small"
                color="primary"
                variant="outlined"
                label={t('mweb.podHistory.seatsChip', { vars: { count: seats } })}
                data-testid="ph-seats-chip"
              />
            )}
          </Stack>
        )}
      </Stack>
    </Box>
  );
}
