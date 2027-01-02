import { Alert, Stack, Typography } from '@mui/material';
import { HostOfferActions, offerTermsLabel, rupees, usePodVenueOffer } from '@duncit/availability-calendar';
import { currentOfferTerms, isFreeArrangement, moneyRangeText, offerQuoteRange } from '@duncit/utils';

import { useTranslation } from '../../i18n/useTranslation';

interface Props {
  podId: string;
  podTitle: string;
  venueName: string;
  /** Re-reads what shows the request, after any answer. */
  onAnswered: () => void;
}

/** The venue's counter in two lines, with the host's accept, reject and counter back. */
export default function CounterSummary({ podId, podTitle, venueName, onAnswered }: Readonly<Props>) {
  const { t } = useTranslation();
  const { offer, error } = usePodVenueOffer(podId);
  if (error) return <Alert severity="error">{t('mweb.hostRequestToast.loadFailed')}</Alert>;
  if (!offer) return null;

  const terms = currentOfferTerms(offer);
  const range = offerQuoteRange(terms.quote, terms.quoteMin);
  return (
    <Stack spacing={1} data-testid="host-counter-summary">
      <Stack spacing={0.25}>
        <Typography variant="subtitle2">{offerTermsLabel(t, terms.model, terms.rate)}</Typography>
        {!isFreeArrangement(offer) && (
          <Typography variant="body2">
            {t('mweb.hostRequestToast.youPay', { vars: { amount: moneyRangeText(range.totalMin, range.totalMax, rupees) } })}
          </Typography>
        )}
        {terms.note && (
          <Typography variant="body2" sx={{ color: 'text.secondary' }}>
            {terms.note}
          </Typography>
        )}
      </Stack>
      <HostOfferActions offer={offer} subject={{ pod_id: podId, pod_title: podTitle, venue_name: venueName }} onDone={onAnswered} />
    </Stack>
  );
}
