import { gql } from '@apollo/client';
import { useQuery } from '@apollo/client/react';
import { foodSellerCopy } from '@duncit/i18n';
import { FOOD_SELLER_TERMS_SDL, type FoodSellerTerms } from '@duncit/utils';
import { Box, Link, Stack, Typography } from '@mui/material';
import GrievanceContact from '../../../components/booking-terms/GrievanceContact';
import { useBrandingAssets } from '../../../hooks/useBrandingAssets';
import { useTranslation } from '../../../i18n/useTranslation';

const FOOD_SELLER_TERMS = gql(FOOD_SELLER_TERMS_SDL);

interface Props {
  venueId: string;
  /** Whether this bill carries GST; its own line or note is in the totals. */
  gstCharged: boolean;
}

/**
 * Who sells the food, what happens to the money and what the guest's details
 * are used for — read above the name and mobile number, before paying.
 */
export default function FoodBeforePay({ venueId, gstCharged }: Readonly<Props>) {
  const { t } = useTranslation();
  const { privacyUrl } = useBrandingAssets();
  const { data } = useQuery<{ foodSellerTerms: FoodSellerTerms }>(FOOD_SELLER_TERMS, { variables: { venueId } });
  const copy = foodSellerCopy(t, data?.foodSellerTerms, gstCharged);

  return (
    <Stack component="section" spacing={1} aria-label={copy.title} data-testid="food-before-pay">
      <Typography component="h3" sx={{ fontSize: '1rem', fontWeight: 600 }}>
        {copy.title}
      </Typography>
      {copy.parties.map((party) => (
        <Box key={party.field} data-testid={`food-before-pay-${party.field}`}>
          <Typography variant="caption" component="p" sx={{ color: 'text.secondary' }}>
            {party.label}
          </Typography>
          <Typography variant="body2" sx={{ wordBreak: 'break-word' }}>
            {party.value}
          </Typography>
        </Box>
      ))}
      <Stack component="ul" spacing={0.5} sx={{ m: 0, pl: 2.5 }}>
        {copy.rules.map((rule) => (
          <Typography key={rule.key} component="li" variant="body2" data-testid={`food-before-pay-${rule.key}`}>
            {rule.text}
          </Typography>
        ))}
      </Stack>
      <GrievanceContact />
      <Typography variant="caption" sx={{ color: 'text.secondary' }} data-testid="food-before-pay-privacy">
        {copy.privacy}{' '}
        <Link href={privacyUrl} target="_blank" rel="noopener" data-testid="food-before-pay-privacy-link">
          {copy.privacyLink}
        </Link>
      </Typography>
    </Stack>
  );
}
