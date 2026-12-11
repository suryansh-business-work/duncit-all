import { Box, LinearProgress, Paper, Stack, Typography } from '@mui/material';
import { alpha } from '@mui/material/styles';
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

interface CardProps {
  label: string;
  amount: number;
  caption: string;
  /** The sure payout is tinted: green when it pays, red when it is a loss. The max payout sits on a plain card. */
  sure: boolean;
  testId: string;
}

/** One payout card: its name, the amount big, and when it is paid. */
function PayoutCard({ label, amount, caption, sure, testId }: Readonly<CardProps>) {
  const tone = amount > 0 ? 'success' : 'error';
  const ink = sure ? `${tone}.dark` : 'text.primary';
  return (
    <Box
      data-testid={testId}
      sx={(theme) => ({
        flex: 1,
        minWidth: 0,
        borderRadius: 1.5,
        px: 1.5,
        py: 1.25,
        bgcolor: sure ? alpha(theme.palette[tone].main, 0.1) : 'action.hover',
      })}
    >
      <Typography variant="caption" component="p" sx={{ fontWeight: 700, color: sure ? ink : 'text.secondary' }}>
        {label}
      </Typography>
      <Typography variant="h6" component="p" data-testid={`${testId}-amount`} sx={{ fontWeight: 800, color: ink }}>
        {rupees(amount)}
      </Typography>
      <Typography variant="caption" component="p" sx={{ color: 'text.secondary' }}>
        {caption}
      </Typography>
    </Box>
  );
}

/**
 * "Your payout — only you can see this": the Sure payout, what the reader
 * takes home when the pod just goes ahead, and the Max payout with every seat
 * sold, as two cards — one card when both are the same money. Then the
 * go-ahead rule and the capacity. Only the reader's own side ever reaches the
 * client (`VenueOfferPayout`). A sure payout at or below ₹0 reads in the error
 * colour. Native twin: OfferPayoutView.
 */
export default function OfferPayoutView({ payout, loading = false, minPaidGuests = null }: Readonly<Props>) {
  const { t } = useTranslation();
  if (!payout) {
    return loading ? <LinearProgress aria-label={t('availability.agreement.payoutLoading')} data-testid="offer-payout-loading" /> : null;
  }
  const { min, max } = payout;
  const range = t('availability.agreement.payoutRange', { vars: { min: rupees(min.amount), max: rupees(max.amount) } });

  return (
    <Paper variant="outlined" sx={{ p: 1.5 }} role="group" aria-label={t('availability.agreement.payoutTitle')} data-testid="offer-payout">
      <Stack spacing={0.75}>
        <Stack direction="row" spacing={0.75} sx={{ alignItems: 'center' }}>
          <LockOutlinedIcon fontSize="small" color="action" aria-hidden />
          <Typography variant="subtitle2" component="p" sx={{ fontWeight: 800 }}>
            {t('availability.agreement.payoutTitle')}
          </Typography>
        </Stack>
        <Typography variant="caption" sx={{ color: 'text.secondary' }}>
          {t('availability.agreement.payoutPrivate')}
        </Typography>
        <Stack direction="row" spacing={1} aria-label={range} data-testid="offer-payout-cards">
          <PayoutCard
            sure
            testId="offer-payout-min"
            label={t('availability.agreement.payoutMin')}
            amount={min.amount}
            caption={t('availability.agreement.payoutMinAt', { vars: { count: min.paid_guests } })}
          />
          {min.amount === max.amount ? null : (
            <PayoutCard
              sure={false}
              testId="offer-payout-max"
              label={t('availability.agreement.payoutMax')}
              amount={max.amount}
              caption={t('availability.agreement.payoutMaxAt', { vars: { count: max.paid_guests } })}
            />
          )}
        </Stack>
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
