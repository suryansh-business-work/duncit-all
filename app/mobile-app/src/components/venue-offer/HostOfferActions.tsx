import { useState } from 'react';
import { slotSpanLabel } from '@duncit/slots';
import {
  currentOfferTerms,
  hostOfferActions,
  isFreeArrangement,
  offerCounterAllowance,
  offerQuoteRange,
} from '@duncit/utils';

import { VenueOfferCounterForm } from '@/forms/venue-offer-counter';
import { useDateFormat } from '@/hooks/useDateFormat';
import type { HostOfferAnswers, PodVenueOffer } from '@/hooks/usePodVenueOffer';
import { useTranslation } from '@/hooks/useTranslation';
import { fireAndForget } from '@/utils/fire-and-forget';
import { offerAnswerCopy } from './answer-copy';
import { HostAcceptSheet } from './HostAcceptSheet';
import { OfferActionButtons } from './OfferActionButtons';
import { OfferAnswerSheet } from './OfferAnswerSheet';
import { offerMoneyRange } from './offer-format';

interface Props {
  /** The host's pod — what the counter-back is priced and sent for. */
  podId: string;
  /** The pod's live offer (`usePodVenueOffer`), with the pod's own ticket price and minimum. */
  offer: PodVenueOffer;
  /** Named in the accept's confirmation. */
  podTitle: string;
  venueName: string;
  answers: HostOfferAnswers;
}

/** The sheet open, and the round the host read when they opened it — the round the answer is sent for. */
interface OpenSheet {
  sheet: 'accept' | 'reject' | 'counter';
  round: number;
}

/**
 * What the host can do with the venue's counter while it waits on them: Accept
 * it (the pod goes live), Reject it (the hold is released; they may send a new
 * offer) or Counter back with terms of their own while they have counters
 * left — each in its own sheet, sent for the round they read when they opened
 * it, so terms that moved meanwhile are refused (OFFER_CHANGED) rather than
 * answered unseen. Accepting or countering a paid pod may change its ticket
 * price and minimum paid guests beside it, with the host's own payout shown
 * live. A free venue or a free pod is never countered. Nothing once it is not
 * their move. mWeb twin: HostOfferActions.
 */
export function HostOfferActions({ podId, offer, podTitle, venueName, answers }: Readonly<Props>) {
  const { t } = useTranslation();
  const fmt = useDateFormat();
  const [open, setOpen] = useState<OpenSheet | null>(null);
  const free = isFreeArrangement(offer);
  const answerable = hostOfferActions(offer);
  const actions = { ...answerable, counter: answerable.counter && !free };
  const terms = currentOfferTerms(offer);
  const openSheet = (sheet: OpenSheet['sheet']) => setOpen({ sheet, round: offer.round });
  const close = () => {
    answers.clearError();
    setOpen(null);
  };
  const settle = (answered: Promise<boolean>) =>
    fireAndForget(answered.then((done) => done && close()));
  const range = offerQuoteRange(terms.quote, terms.quoteMin);
  const vars = {
    pod: podTitle,
    venue: venueName,
    when: slotSpanLabel(offer.start_at, offer.end_at, false, fmt, t('availability.wholeDay')),
    amount: offerMoneyRange(range.venueMin, range.venueMax),
  };

  return (
    <>
      <OfferActionButtons
        testIDPrefix="host-offer"
        actions={actions}
        allowance={offerCounterAllowance(offer, 'HOST')}
        free={free}
        busy={answers.busy}
        onAccept={() => openSheet('accept')}
        onReject={() => openSheet('reject')}
        onCounter={() => openSheet('counter')}
      />
      {open?.sheet === 'accept' ? (
        <HostAcceptSheet
          podId={podId}
          offer={offer}
          copy={offerAnswerCopy(t, 'HOST', 'accept', vars, free)}
          busy={answers.busy}
          error={answers.error}
          onClose={close}
          onConfirm={(podTerms) => settle(answers.accept(open.round, podTerms))}
        />
      ) : null}
      {open?.sheet === 'reject' ? (
        <OfferAnswerSheet
          choice="reject"
          copy={offerAnswerCopy(t, 'HOST', 'reject', vars, free)}
          busy={answers.busy}
          error={answers.error}
          onClose={close}
          onConfirm={(reason) => settle(answers.reject(reason, open.round))}
        />
      ) : null}
      {open?.sheet === 'counter' ? (
        <VenueOfferCounterForm
          side="HOST"
          target={{ side: 'HOST', podId }}
          terms={terms}
          maxGuests={offer.pax}
          busy={answers.busy}
          error={answers.error}
          podTerms={{
            pod: { ticket_price: offer.ticket_price, min_paid_guests: offer.min_paid_guests },
            spots: offer.pax,
          }}
          onClose={close}
          onSend={(next, note, podTerms) =>
            settle(answers.counter(next, note, open.round, podTerms))
          }
        />
      ) : null}
    </>
  );
}
