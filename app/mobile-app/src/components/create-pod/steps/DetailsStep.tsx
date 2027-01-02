import type { ReactNode } from 'react';
import { YStack } from 'tamagui';
import type { CreatePodScreen } from '@duncit/utils';

import { OwnVenueReviewNote } from '../own-venue/OwnVenueReviewNote';
import { PodSummaryCard } from '../PodSummaryCard';
import { ReviewPayout } from '../ReviewPayout';
import { ReviewRows } from '../ReviewRows';
import { OnScreen } from '../ScreenGate';
import { TermsAgreement } from '../TermsAgreement';
import type {
  CreatePodClub,
  CreatePodForm,
  CreatePodHostCategory,
  CreatePodVenue,
} from '../create-pod.types';
import type { VenueQuoteState } from './VenueSlotStep/VenueQuoteCard';
import { HostLockedNote } from '../HostLockedNote';
import { BasicsStep } from './BasicsStep';

interface Props {
  form: CreatePodForm;
  hostCategories: CreatePodHostCategory[];
  clubs: CreatePodClub[];
  venues: CreatePodVenue[];
  currencySymbol: string;
  /** Back to the screen an answer on Review came from. */
  onEdit: (screen: CreatePodScreen) => void;
  /** Off in Club Admin mode — the Organizer Terms are the host's undertaking. */
  showTerms: boolean;
  /** Club Admin mode's host assignment, placed before the terms. */
  assignHosts?: ReactNode;
  /** The payout Money showed for the pod's offer to its venue. */
  payout: VenueQuoteState['payout'];
}

/** Step 4 — Details: the pod page (what the pod is about), then Review — what
 * is settled, the host's payout and the Organizer Terms that gate Create Pod.
 * mWeb twin: DetailsStep. */
export function DetailsStep({
  form,
  hostCategories,
  clubs,
  venues,
  currencySymbol,
  onEdit,
  showTerms,
  assignHosts,
  payout,
}: Readonly<Props>) {
  return (
    <YStack gap={16} testID="create-pod-details-step">
      <OnScreen name="review">
        <PodSummaryCard
          form={form}
          venues={venues}
          currencySymbol={currencySymbol}
          onEdit={() => onEdit('time')}
        />
        <ReviewRows
          form={form}
          clubs={clubs}
          venues={venues}
          currencySymbol={currencySymbol}
          onEdit={onEdit}
        />
        <ReviewPayout
          payout={payout}
          minPaidGuests={Number(form.watch('min_paid_guests_text')) || null}
        />
        <OwnVenueReviewNote form={form} />
      </OnScreen>
      <OnScreen name="page">
        <BasicsStep form={form} hostCategories={hostCategories} />
        <HostLockedNote kind="details" />
      </OnScreen>
      <OnScreen name="review">
        {assignHosts}
        {assignHosts ? <HostLockedNote /> : null}
        {showTerms ? <TermsAgreement form={form} /> : null}
      </OnScreen>
    </YStack>
  );
}
