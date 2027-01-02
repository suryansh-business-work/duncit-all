import { Stack } from '@mui/material';
import type { CreatePodScreen } from '@duncit/utils';
import PodSummaryCard from '../PodSummaryCard';
import ReviewPayout from '../ReviewPayout';
import ReviewRows from '../ReviewRows';
import TermsAgreement from '../TermsAgreement';
import OnScreen from '../ScreenGate';
import BasicsStep from './BasicsStep';
import OwnVenueReviewNote from '../own-venue/OwnVenueReviewNote';
import type { CreatePodClub, CreatePodForm, CreatePodHostCategory, CreatePodVenue } from '../create-pod.types';

interface Props {
  form: CreatePodForm;
  hostCategories: CreatePodHostCategory[];
  clubs: CreatePodClub[];
  venues: CreatePodVenue[];
  /** Back to the screen an answer on Review came from. */
  onEdit: (screen: CreatePodScreen) => void;
}

/** Step 4 — Details: the pod page (what the pod is about), then Review — what
 * is settled, the host's payout and the Organizer Terms that gate Create Pod.
 * Native twin: DetailsStep. */
export default function DetailsStep({ form, hostCategories, clubs, venues, onEdit }: Readonly<Props>) {
  return (
    <Stack data-testid="create-pod-details-step" spacing={2}>
      <OnScreen name="review">
        <PodSummaryCard form={form} venues={venues} onEdit={() => onEdit('time')} />
        <ReviewRows form={form} clubs={clubs} venues={venues} onEdit={onEdit} />
        <ReviewPayout form={form} venues={venues} />
        <OwnVenueReviewNote form={form} />
      </OnScreen>
      <OnScreen name="page">
        <BasicsStep form={form} hostCategories={hostCategories} />
      </OnScreen>
      <OnScreen name="review">
        <TermsAgreement form={form} />
      </OnScreen>
    </Stack>
  );
}
