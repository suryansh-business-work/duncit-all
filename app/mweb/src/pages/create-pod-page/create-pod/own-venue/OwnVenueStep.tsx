import { Stack } from '@mui/material';
import OnScreen from '../ScreenGate';
import PodScheduleFields from '../PodScheduleFields';
import type { CreatePodForm } from '../create-pod.types';
import OwnVenueFields from './OwnVenueFields';
import VenueSourceChoice from './VenueSourceChoice';

/** Where & when for a pod at the host's own venue: the venue's details, then its
 * window picked by hand — there is no venue calendar to book. Native twin. */
export default function OwnVenueStep({ form }: Readonly<{ form: CreatePodForm }>) {
  return (
    <Stack data-testid="create-pod-own-venue-step" spacing={2}>
      <OnScreen name="venue">
        <Stack spacing={2}>
          <VenueSourceChoice form={form} />
          <OwnVenueFields form={form} />
        </Stack>
      </OnScreen>
      <OnScreen name="time">
        <PodScheduleFields form={form} />
      </OnScreen>
    </Stack>
  );
}
