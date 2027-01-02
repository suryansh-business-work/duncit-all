import { YStack } from 'tamagui';

import type { HostVenueOptions } from '@/hooks/useHostVenueOptions';
import { formatDurationBetween } from '@/utils/date-format';
import { PodScheduleFields } from '../PodScheduleFields';
import { parseDateTimeText } from '../create-pod.form';
import type { CreatePodForm } from '../create-pod.types';
import { OnScreen } from '../ScreenGate';
import { HostVenueEditNote } from './HostVenueEditNote';
import { OwnVenueFields } from './OwnVenueFields';
import { VenueSourceChoice } from './VenueSourceChoice';

/** Where & when for a pod at the host's own venue: the venue's details, then its
 * window picked by hand — there is no venue calendar to book. mWeb twin. */
export function OwnVenueStep({
  form,
  options,
  forClubAdmin,
}: Readonly<{ form: CreatePodForm; options: HostVenueOptions | null; forClubAdmin: boolean }>) {
  const start = parseDateTimeText(form.watch('pod_date_time_text'));
  const duration = formatDurationBetween(
    start,
    parseDateTimeText(form.watch('pod_end_date_time_text')),
  );

  return (
    <YStack testID="create-pod-own-venue-step" gap={16}>
      <OnScreen name="venue">
        {forClubAdmin ? (
          <HostVenueEditNote form={form} />
        ) : (
          <YStack gap={16}>
            <VenueSourceChoice form={form} options={options} />
            <OwnVenueFields form={form} options={options} />
          </YStack>
        )}
      </OnScreen>
      <OnScreen name="time">
        <PodScheduleFields control={form.control} startDateTime={start} duration={duration} />
      </OnScreen>
    </YStack>
  );
}
