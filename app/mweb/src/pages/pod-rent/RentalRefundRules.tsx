import { rentalRefundCopy } from '@duncit/i18n';
import { Box, Stack, Typography } from '@mui/material';
import { useTranslation } from '../../i18n/useTranslation';
import type { CheckoutRentals } from './useCheckoutRentals';

interface Props {
  rentals: CheckoutRentals;
  /** False on a free pod, where giving up the spot releases the items at once. */
  paidSpot: boolean;
}

/** What comes back of the rental money, read before paying. Nothing until Finance's rule has loaded. */
export default function RentalRefundRules({ rentals, paidSpot }: Readonly<Props>) {
  const { t } = useTranslation();
  const { totals, settings } = rentals;
  if (totals.count === 0 || !settings) return null;
  const copy = rentalRefundCopy(t, { rentRefundable: settings.rent_refundable_on_backout, paidSpot });
  return (
    <Box component="section" aria-label={copy.title} data-testid="rental-refund-rules">
      <Typography component="h3" variant="subtitle2" sx={{ mb: 0.5 }}>
        {copy.title}
      </Typography>
      <Stack component="ul" spacing={0.5} sx={{ m: 0, pl: 2.5 }}>
        {copy.rules.map((rule) => (
          <Typography key={rule.key} component="li" variant="body2" data-testid={`rental-refund-${rule.key}`}>
            {rule.text}
          </Typography>
        ))}
      </Stack>
    </Box>
  );
}
