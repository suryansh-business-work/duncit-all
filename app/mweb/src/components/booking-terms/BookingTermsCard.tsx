import { gql } from '@apollo/client';
import { useQuery } from '@apollo/client/react';
import { bookingTermsCopy } from '@duncit/i18n';
import { BOOKING_TERMS_SDL, REFUND_POLICY_SLUG, backoutRefundPerSpot, type BookingTerms } from '@duncit/utils';
import { Box, Link, Stack, Typography } from '@mui/material';
import { useTranslation } from '../../i18n/useTranslation';
import { formatMoney } from '../../pages/checkout-page/checkoutMath';
import { SURFACE_SX } from '../../theme';
import { useDateFormat } from '../../utils/dateFormat';

const BOOKING_TERMS = gql(BOOKING_TERMS_SDL);

interface Props {
  podId?: string;
  productIds?: string[];
  /** One spot's price. Left out when no spot is paid for. */
  spotPrice?: number;
  currency: string;
  /** Beside the Pay button, where paying is agreeing. */
  atCheckout?: boolean;
}

/** Who the guest deals with and what they get back, read before paying. Twin of the app's card. */
export default function BookingTermsCard({ podId, productIds, spotPrice, currency, atCheckout }: Readonly<Props>) {
  const { t } = useTranslation();
  const { formatDateTime } = useDateFormat();
  const { data } = useQuery<{ bookingTerms: BookingTerms }>(BOOKING_TERMS, { variables: { podId, productIds } });
  const terms = data?.bookingTerms;
  if (!terms) return null;
  const spot = spotPrice
    ? {
        price: formatMoney(currency, spotPrice),
        refund: formatMoney(currency, backoutRefundPerSpot(spotPrice, terms.backout_deduction_pct)),
        minimumCheckedAt: terms.min_guests_checked_at ? formatDateTime(terms.min_guests_checked_at) : '',
      }
    : null;
  const copy = bookingTermsCopy(t, terms, spot);

  return (
    <Box component="section" aria-label={copy.title} data-testid="booking-terms" sx={{ ...SURFACE_SX, p: 2 }}>
      <Typography component="h2" sx={{ fontSize: '1rem', fontWeight: 600, mb: 1 }}>
        {copy.title}
      </Typography>
      <Stack component="ul" spacing={0.75} sx={{ m: 0, pl: 2.5 }}>
        {copy.rules.map((rule) => (
          <Typography key={rule.key} component="li" variant="body2" data-testid={`booking-terms-${rule.key}`}>
            {rule.text}
          </Typography>
        ))}
      </Stack>
      <Stack component="dl" spacing={0.75} sx={{ mt: 1.5, mb: 1.5 }}>
        {copy.parties.map((party) => (
          <Box key={party.field} data-testid={`booking-terms-${party.field}`}>
            <Typography component="dt" variant="caption" sx={{ color: 'text.secondary' }}>
              {party.label}
            </Typography>
            <Typography component="dd" variant="body2" sx={{ m: 0, wordBreak: 'break-word' }}>
              {party.value}
            </Typography>
          </Box>
        ))}
      </Stack>
      {/* A new tab, so a half-filled checkout is still there on the way back. */}
      <Link
        href={`/policies/${REFUND_POLICY_SLUG}`}
        target="_blank"
        rel="noopener"
        variant="body2"
        data-testid="booking-terms-policy"
      >
        {copy.policyLink}
      </Link>
      {atCheckout && (
        <Typography variant="body2" data-testid="booking-terms-agree" sx={{ mt: 1 }}>
          {copy.agree}
        </Typography>
      )}
    </Box>
  );
}
