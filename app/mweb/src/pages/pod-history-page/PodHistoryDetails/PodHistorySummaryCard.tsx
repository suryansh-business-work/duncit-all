import { Box, Stack, Typography } from '@mui/material';
import { radii, spacing } from '@duncit/auth-tokens';
import { isPodPast } from '@duncit/utils';
import { useTranslation } from '../../../i18n/useTranslation';
import { SURFACE_SX } from '../../../theme';
import PodHistoryCover from '../PodHistoryCover';
import StatusPill from '../StatusPill';
import { statusTone } from '../statusTone';
import type { BookingPayment, BookingTicket, PodHistoryItem } from '../queries';
import BookingFacts from './BookingFacts';
import BookingTicketStub from './BookingTicketStub';

interface Props {
  item: PodHistoryItem;
  ticket: BookingTicket | null;
  payment: BookingPayment | null;
  imageUrl: string | undefined;
  statusLabel: string;
  refundText: string;
  showRefundState: boolean;
  coinsRefunded: number;
  dateText: string;
  priceCaption: string;
}

/** The booking drawn as its ticket: photo and state, the facts, then the code
 * for the door while the pod is still to come. */
export default function PodHistorySummaryCard({
  item,
  ticket,
  payment,
  imageUrl,
  statusLabel,
  refundText,
  showRefundState,
  coinsRefunded,
  dateText,
  priceCaption,
}: Readonly<Props>) {
  const { t } = useTranslation();
  const past = isPodPast(item.pod?.pod_date_time);
  const qr = item.status === 'JOINED' && !past ? ticket?.qr_token_image : undefined;
  return (
    /* The tour's first step. It lives here and not on the history LIST
        because the ticket and back-out controls only exist on this page — and
        a tour that resolves on the list would open there, one step long, and
        record itself as shown. */
    <Box
      data-tour="booking-summary"
      data-testid="ph-summary-card"
      sx={{ ...SURFACE_SX, borderRadius: `${radii.xs}px`, overflow: 'hidden' }}
    >
      {/* "Visited" once the pod has happened — "Joined" is a promise about
          something still ahead. */}
      <PodHistoryCover src={imageUrl} testId="ph-cover">
        <StatusPill onPhoto testId="ph-status-chip" tone={statusTone(item.status, past)} label={statusLabel} />
      </PodHistoryCover>
      <Box sx={{ p: `${spacing.card}px` }}>
        <Typography
          component="h2"
          data-testid="ph-summary-title"
          sx={{ fontSize: 21, lineHeight: '28px', fontWeight: 700 }}
        >
          {item.pod?.pod_title ?? t('mweb.podHistory.podDetailsTitle')}
        </Typography>
        <BookingFacts
          item={item}
          ticket={ticket}
          payment={payment}
          dateText={dateText}
          priceCaption={priceCaption}
          past={past}
        />
        {/* No refund state at all unless one is actually in play, and the word
            comes from the request rather than the booking — the booking's own
            copy is never written for a partial. */}
        {(showRefundState || coinsRefunded > 0) && (
          <Stack
            direction="row"
            sx={{
              flexWrap: 'wrap',
              gap: `${spacing.sm}px`,
              mt: `${spacing.md}px`,
            }}
          >
            {showRefundState && (
              <StatusPill
                testId="ph-refund-chip"
                label={t('mweb.podHistory.refundChip', {
                  vars: { status: refundText },
                })}
              />
            )}
            {coinsRefunded > 0 && (
              <StatusPill testId="ph-coins-chip" label={`${t('mweb.coin.refundCoins')}: ${coinsRefunded}`} />
            )}
          </Stack>
        )}
        {qr && <BookingTicketStub qr={qr} seats={item.seats ?? 1} />}
      </Box>
    </Box>
  );
}
