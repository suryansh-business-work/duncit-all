import { LinearProgress, Paper, Stack, Typography } from '@mui/material';
import LockOutlinedIcon from '@mui/icons-material/LockOutlined';
import { useTranslation } from '@duncit/app-settings';
import type { OfferPayout } from '@duncit/utils';
import { rupees } from '../../pricing/format';

interface Props {
  /** The reader's own payout, as the server worked it out; null or left out shows nothing (a free booking, no ticket yet). */
  payout?: OfferPayout | null;
  /** The server is still working it out. */
  loading?: boolean;
  /** The host's minimum paid guests: says the pod goes ahead at it, and that their seat does not count. Left out for the venue. */
  minPaidGuests?: number | null;
}

/**
 * "Your payout — only you can see this": the least the reader takes home when
 * the pod just goes ahead and the most with every seat sold, in big plain
 * numbers with one short line each, then the go-ahead rule and the capacity.
 * Only the reader's own side ever reaches the client (`VenueOfferPayout`).
 * A least amount at or below ₹0 reads in the error colour.
 */
export default function OfferPayoutView({ payout, loading = false, minPaidGuests = null }: Readonly<Props>) {
  const { t } = useTranslation();
  if (!payout) {
    return loading ? <LinearProgress aria-label={t('availability.agreement.payoutLoading')} data-testid="offer-payout-loading" /> : null;
  }
  const { min, max } = payout;
  const headline =
    min.amount === max.amount ? rupees(max.amount) : t('availability.agreement.payoutRange', { vars: { min: rupees(min.amount), max: rupees(max.amount) } });

  return (
    <Paper variant="outlined" sx={{ p: 1.5 }} role="group" aria-label={t('availability.agreement.payoutTitle')} data-testid="offer-payout">
      <Stack spacing={0.5}>
        <Stack direction="row" spacing={0.75} sx={{ alignItems: 'center' }}>
          <LockOutlinedIcon fontSize="small" color="action" aria-hidden />
          <Typography variant="subtitle2" component="p" sx={{ fontWeight: 800 }}>
            {t('availability.agreement.payoutTitle')}
          </Typography>
        </Stack>
        <Typography variant="caption" sx={{ color: 'text.secondary' }}>
          {t('availability.agreement.payoutPrivate')}
        </Typography>
        <Typography
          variant="h6"
          component="p"
          sx={{ fontWeight: 800, color: min.amount > 0 ? 'text.primary' : 'error.main' }}
          data-testid="offer-payout-headline"
        >
          {headline}
        </Typography>
        <Typography variant="body2" data-testid="offer-payout-min">
          {`${t('availability.agreement.payoutMin')} ${rupees(min.amount)} · ${t('availability.agreement.payoutMinAt', { vars: { count: min.paid_guests } })}`}
        </Typography>
        <Typography variant="body2" data-testid="offer-payout-max">
          {`${t('availability.agreement.payoutMax')} ${rupees(max.amount)} · ${t('availability.agreement.payoutMaxAt', { vars: { count: max.paid_guests } })}`}
        </Typography>
        {minPaidGuests ? (
          <Typography variant="caption" sx={{ color: 'text.secondary', fontWeight: 700 }} data-testid="offer-payout-confirms">
            {t('availability.agreement.confirmsAt', { vars: { count: minPaidGuests } })}
          </Typography>
        ) : null}
        <Typography variant="caption" sx={{ color: 'text.secondary' }} data-testid="offer-payout-capacity">
          {t('availability.agreement.capacity', { vars: { paid: max.paid_guests } })}
        </Typography>
      </Stack>
    </Paper>
  );
}
