import { Box, Stack, Typography } from '@mui/material';
import { useTranslation } from '@duncit/app-settings';
import { venueOfferTermsLine } from '@duncit/utils';
import { money } from '../../pod-finance-page/queries';
import type { ReleaseAgreedTerms } from './release-terms';

interface Props {
  agreed: ReleaseAgreedTerms;
  symbol: string;
}

/**
 * The booking offer the venue's amount was agreed at — "Per guest · ₹300.00
 * per guest" — frozen on the release at completion, so Finance approves the
 * venue's side against the terms both sides accepted. The words are the venue
 * booking's own (`availability.offers.*`, shipped by every portal). When the
 * venue-offer pricing switches put the venue's GST or Duncit's commission
 * inside that price, a line says so: the venue's amount is then after the
 * commission, not the whole agreed price. Older releases froze neither.
 */
export default function AgreedTermsLine({ agreed, symbol }: Readonly<Props>) {
  const { t } = useTranslation();
  const value = venueOfferTermsLine(t, agreed.model, money(symbol, agreed.rate));
  const notes = [
    agreed.commissionInclusive && t('finance.paymentRelease.agreedCommissionIncluded'),
    agreed.gstInclusive && t('finance.paymentRelease.venueGstIncluded'),
  ].filter((note): note is string => typeof note === 'string');

  return (
    <Box data-testid="release-agreed-terms" sx={{ mb: 0.75 }}>
      <Stack direction="row" spacing={2} sx={{ justifyContent: 'space-between' }}>
        <Typography variant="body2">{t('availability.offers.agreedTerms')}</Typography>
        <Typography variant="body2" sx={{ textAlign: 'end' }}>
          {value}
        </Typography>
      </Stack>
      {notes.map((note) => (
        <Typography key={note} variant="caption" sx={{ color: 'text.secondary', display: 'block' }}>
          {note}
        </Typography>
      ))}
    </Box>
  );
}
