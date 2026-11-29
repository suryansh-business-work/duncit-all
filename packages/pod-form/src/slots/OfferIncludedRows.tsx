import { Stack, Typography } from '@mui/material';
import { moneyRangeText, venueQuoteLines, type VenueQuote } from '@duncit/utils';
import { useTranslation } from '../i18n/useTranslation';
import { PODFORM_INCLUDED_KEY } from './offerQueries';

interface Props {
  /** The offer priced at the pod's spots — the most guests. */
  quote: VenueQuote;
  /** The same offer at the venue's minimum guests (null: none priced) — each part then reads as a range. */
  quoteMin: VenueQuote | null;
  money: (rupees: number) => string;
  /** A ranged offer already has its own "venue receives" row: leave it out here. */
  skipVenueReceives?: boolean;
}

/**
 * What the offered amount already holds, under "Already in the total": the
 * venue's GST and Duncit's fee when the venue-offer pricing switches put them
 * inside the price, and what the venue receives after them — the rows
 * `venueQuoteLines` lists as `included`, in this form's own copy. Nothing when
 * both parts are added on top (the total then already says it all).
 */
export default function OfferIncludedRows({ quote, quoteMin, money, skipVenueReceives = false }: Readonly<Props>) {
  const { t } = useTranslation();
  const rows = venueQuoteLines(quote, money).included.filter(
    (line) => !(skipVenueReceives && line.id === 'venue-receives'),
  );
  if (rows.length === 0) return null;
  const low = quoteMin ? venueQuoteLines(quoteMin, money).included : [];
  const lowOf = (id: string, fallback: number) => low.find((line) => line.id === id)?.amount ?? fallback;

  return (
    <Stack spacing={0.25} data-testid="pod-form-offer-included">
      <Typography variant="caption" sx={{ color: 'text.secondary', fontWeight: 700 }}>
        {t('podForm.offer.includedTitle')}
      </Typography>
      {rows.map((line) => (
        <Stack
          key={line.id}
          direction="row"
          spacing={2}
          sx={{ justifyContent: 'space-between' }}
          data-testid={`pod-form-offer-included-${line.id}`}
        >
          <Typography variant="caption" sx={{ color: 'text.secondary' }}>
            {t(PODFORM_INCLUDED_KEY[line.id] ?? line.labelKey, { vars: line.vars })}
          </Typography>
          <Typography variant="caption" sx={{ color: 'text.secondary' }}>
            {moneyRangeText(lowOf(line.id, line.amount), line.amount, money)}
          </Typography>
        </Stack>
      ))}
    </Stack>
  );
}
