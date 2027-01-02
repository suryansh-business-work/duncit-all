import { useEffect } from 'react';
import { Text, YStack } from 'tamagui';
import { spacing } from '@duncit/auth-tokens';
import { currentOfferTerms, isFreeArrangement, offerQuoteRange } from '@duncit/utils';

import { HostOfferActions } from '@/components/venue-offer/HostOfferActions';
import { offerMoneyRange, offerTermsText } from '@/components/venue-offer/offer-format';
import { usePodVenueOffer } from '@/hooks/usePodVenueOffer';
import { useTranslation } from '@/hooks/useTranslation';
import { useVenueToastStore } from '@/stores/venue-toast.store';

interface Props {
  podId: string;
  podTitle: string;
  venueName: string;
  /** Re-reads what shows the request, after any answer. */
  onAnswered: () => void;
}

/** The venue's counter in two lines, with the host's accept, reject and counter back. */
export function CounterSummary({ podId, podTitle, venueName, onAnswered }: Readonly<Props>) {
  const { t } = useTranslation();
  const { offer, failed, host } = usePodVenueOffer(podId, onAnswered);
  const showNotice = useVenueToastStore((s) => s.showNotice);
  // The answer closes this sheet, so what it came to is said over the cards.
  useEffect(() => {
    if (host.notice) showNotice(host.notice);
  }, [host.notice, showNotice]);
  if (!offer) {
    return failed ? (
      <Text role="alert" fontSize={13} color="$danger">
        {t('mweb.hostRequestToast.loadFailed')}
      </Text>
    ) : null;
  }

  const terms = currentOfferTerms(offer);
  const range = offerQuoteRange(terms.quote, terms.quoteMin);
  return (
    <YStack gap={spacing.sm} testID="host-counter-summary">
      <YStack>
        <Text fontSize={14} fontWeight="700" color="$color">
          {offerTermsText(t, terms.model, terms.rate)}
        </Text>
        {isFreeArrangement(offer) ? null : (
          <Text fontSize={13} color="$color">
            {t('mweb.hostRequestToast.youPay', {
              vars: { amount: offerMoneyRange(range.totalMin, range.totalMax) },
            })}
          </Text>
        )}
        {terms.note ? (
          <Text fontSize={13} color="$muted">
            {terms.note}
          </Text>
        ) : null}
      </YStack>
      <HostOfferActions
        podId={podId}
        offer={offer}
        podTitle={podTitle}
        venueName={venueName}
        answers={host}
      />
    </YStack>
  );
}
