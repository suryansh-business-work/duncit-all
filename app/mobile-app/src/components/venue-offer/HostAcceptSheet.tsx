import { useMemo } from 'react';
import { useForm } from 'react-hook-form';
import { Text, YStack } from 'tamagui';
import { z } from 'zod';

import { DuncitDialog } from '@/components/DuncitDialog';
import { ConfirmFooter } from '@/components/DuncitDialog/ConfirmFooter';
import type { VenueOfferPodTermsInput } from '@/generated/graphql/graphql';
import { useHostAcceptQuote } from '@/hooks/useHostAcceptQuote';
import type { PodVenueOffer } from '@/hooks/usePodVenueOffer';
import { useTranslation } from '@/hooks/useTranslation';
import { fireAndForget } from '@/utils/fire-and-forget';
import { formResolver } from '@/utils/form-resolver';
import type { AnswerCopy } from './answer-copy';
import { OfferPayoutAnswer, payoutRefused } from './OfferPayoutAnswer';
import {
  podTermsDefaults,
  podTermsInputOf,
  podTermsShape,
  podTermsValid,
  type PodTermsValues,
} from './pod-terms';
import { PodTermsFields } from './PodTermsFields';

interface Props {
  podId: string;
  /** The live offer: the pod's own ticket price, minimum paid guests and places. */
  offer: Pick<PodVenueOffer, 'ticket_price' | 'min_paid_guests' | 'pax' | 'free_pod'>;
  /** The sheet's words (`offerAnswerCopy`, HOST accept). */
  copy: AnswerCopy;
  busy: boolean;
  /** Why the server refused the accept; the sheet stays open to show it. */
  error: string | null;
  onClose: () => void;
  /** `podTerms`: only what the host changed, or null. */
  onConfirm: (podTerms: VenueOfferPodTermsInput | null) => void;
}

/**
 * The host accepting the venue's counter: what goes live, and — for a paid
 * pod — the ticket price and the minimum paid guests they may change beside it,
 * with their own payout on those terms worked out live by the server
 * (`hostAcceptQuote`). A refusal (the host would earn nothing at the minimum)
 * is shown with its reason and the accept waits until the terms work. A free
 * pod changes nothing and earns nothing: it only confirms. mWeb twin:
 * HostAcceptDialog.
 */
export function HostAcceptSheet({
  podId,
  offer,
  copy,
  busy,
  error,
  onClose,
  onConfirm,
}: Readonly<Props>) {
  const { t } = useTranslation();
  const paid = !offer.free_pod;
  const spots = offer.pax;
  const pod = { ticket_price: offer.ticket_price, min_paid_guests: offer.min_paid_guests };
  const schema = useMemo(
    () =>
      paid
        ? z.object(podTermsShape(t, spots))
        : z.object({ ticket_price: z.string(), min_paid_guests: z.string() }),
    [paid, t, spots],
  );
  const { control, handleSubmit, watch } = useForm<PodTermsValues, unknown, PodTermsValues>({
    resolver: formResolver<PodTermsValues>(schema),
    defaultValues: podTermsDefaults(pod),
  });
  const [ticket, minPaid] = watch(['ticket_price', 'min_paid_guests']);
  const values = { ticket_price: ticket, min_paid_guests: minPaid };
  const ready = !paid || podTermsValid(values, spots);
  const podTerms = paid && ready ? podTermsInputOf(pod, values) : null;
  const quote = useHostAcceptQuote(podId, podTerms, ready, t('availability.offers.quoteFailed'));
  const submit = handleSubmit((valid) => onConfirm(paid ? podTermsInputOf(pod, valid) : null));

  return (
    <DuncitDialog
      open
      onClose={onClose}
      testID="host-accept-sheet"
      title={copy.title}
      closeLabel={t('availability.offers.cancel')}
      variant="center"
      dismissOnBackdrop={!busy}
      showCloseButton={false}
      footer={
        <ConfirmFooter
          cancelLabel={t('availability.offers.cancel')}
          confirmLabel={t('availability.offers.accept')}
          busy={busy}
          disabled={quote.isLoading || payoutRefused(quote)}
          destructive={false}
          cancelTestID="offer-answer-cancel"
          confirmTestID="offer-answer-confirm"
          onCancel={onClose}
          onConfirm={() => fireAndForget(submit())}
        />
      }
    >
      <YStack gap={12}>
        {error ? (
          <Text testID="offer-answer-error" role="alert" fontSize={13} color="$danger">
            {error}
          </Text>
        ) : null}
        <Text fontSize={14} color="$muted">
          {copy.message}
        </Text>
        {paid ? (
          <PodTermsFields
            control={control}
            ticketName="ticket_price"
            minName="min_paid_guests"
            spots={spots}
            minValue={minPaid}
          />
        ) : null}
        <OfferPayoutAnswer state={quote} testID="host-accept-payout" />
      </YStack>
    </DuncitDialog>
  );
}
