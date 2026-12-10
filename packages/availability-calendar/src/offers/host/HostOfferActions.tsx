import { useMemo, useState } from 'react';
import { Stack } from '@mui/material';
import { DuncitButton } from '@duncit/buttons';
import { useTranslation } from '@duncit/app-settings';
import { currentOfferTerms, hostOfferActions, isFreeArrangement, offerQuoteRange } from '@duncit/utils';
import AnswerOfferDialog, { type AnswerChoice } from '../AnswerOfferDialog';
import CounterAllowanceNote from '../CounterAllowanceNote';
import CounterOfferDialog from '../CounterOfferDialog';
import { rupeesRange } from '../format';
import type { OfferTarget } from '../offer-target';
import { podTermsSourceOf } from '../pod-terms/pod-terms';
import type { PodOffer } from './queries';

/** The pod an answer is about, and the venue it is booked at — named in the confirmation. */
export interface OfferSubject {
  pod_id: string;
  pod_title: string;
  venue_name: string;
}

interface Props {
  /** The pod's live offer (`usePodVenueOffer`). */
  offer: PodOffer;
  subject: OfferSubject;
  /** A free pod, when the caller knows it: the accept names no amount. The offer's own `free_pod` and a free venue say the same. */
  podIsFree?: boolean;
  /** Re-reads whatever shows the offer, after any answer. */
  onDone: () => unknown;
}

/**
 * What the host can do with the venue's counter while it waits on them: Accept
 * it (the pod goes live), Reject it (the hold is released; they may send a new
 * offer) or Counter back with terms of their own while they have counters left
 * (the note under the answers says how many — or, on a free booking, that it is
 * only accepted or declined). Each opens its own dialog and answers the round
 * it read. Accepting a paid pod's counter may change the pod's ticket and
 * minimum paid guests beside it. Nothing once it is not their move.
 */
export default function HostOfferActions({ offer, subject, podIsFree = false, onDone }: Readonly<Props>) {
  const { t } = useTranslation();
  const [answer, setAnswer] = useState<AnswerChoice | null>(null);
  const [countering, setCountering] = useState(false);
  const free = podIsFree || isFreeArrangement(offer);
  const podTerms = useMemo(() => (free ? null : podTermsSourceOf(offer)), [free, offer]);
  const actions = hostOfferActions(offer);
  if (!actions.accept && !actions.reject && !actions.counter) return null;
  const target: OfferTarget = { side: 'HOST', pod_id: subject.pod_id };
  const terms = currentOfferTerms(offer);
  const range = offerQuoteRange(terms.quote, terms.quoteMin);

  return (
    <>
      <Stack direction="row" spacing={1} useFlexGap sx={{ flexWrap: 'wrap', justifyContent: 'flex-end' }}>
        {actions.reject && (
          <DuncitButton variant="outlined" color="error" onClick={() => setAnswer('reject')} data-testid="host-offer-reject">
            {t('availability.offers.reject')}
          </DuncitButton>
        )}
        {actions.counter && (
          <DuncitButton variant="outlined" onClick={() => setCountering(true)} data-testid="host-offer-counter">
            {t('availability.offers.counter')}
          </DuncitButton>
        )}
        {actions.accept && (
          <DuncitButton variant="contained" onClick={() => setAnswer('accept')} data-testid="host-offer-accept">
            {t('availability.offers.accept')}
          </DuncitButton>
        )}
      </Stack>
      <CounterAllowanceNote offer={offer} side="HOST" />
      <AnswerOfferDialog
        target={target}
        subject={{ ...subject, start_at: offer.start_at, end_at: offer.end_at, pod_is_free: free }}
        choice={answer}
        amount={rupeesRange(range.venueMin, range.venueMax)}
        round={offer.round}
        podTerms={podTerms}
        onClose={() => setAnswer(null)}
        onDone={onDone}
      />
      <CounterOfferDialog open={countering} offer={offer} target={target} onClose={() => setCountering(false)} onDone={onDone} />
    </>
  );
}
