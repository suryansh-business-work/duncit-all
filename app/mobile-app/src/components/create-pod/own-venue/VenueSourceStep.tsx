import type { ReactNode } from 'react';
import { YStack } from 'tamagui';

import { useHostVenueOptions } from '@/hooks/useHostVenueOptions';
import type { CreatePodForm } from '../create-pod.types';
import { OnScreen } from '../ScreenGate';
import { OwnVenueStep } from './OwnVenueStep';
import { VenueSourceChoice } from './VenueSourceChoice';

interface Props {
  form: CreatePodForm;
  /** The venue is already settled (picked on Venue Details, or a Pod Request's). */
  venueSettled: boolean;
  forClubAdmin: boolean;
  /** The Duncit venue step. */
  children: ReactNode;
}

/** Where a physical pod happens: the Duncit venue step, or the host's own venue
 * in its place. mWeb does the same inside VenueSlotStep. */
export function VenueSourceStep({
  form,
  venueSettled,
  forClubAdmin,
  children,
}: Readonly<Props>) {
  const physical = form.watch('pod_mode') === 'PHYSICAL';
  const offers = physical && !venueSettled && !forClubAdmin;
  const options = useHostVenueOptions(offers);

  if (physical && form.watch('venue_source') === 'OWN') {
    return <OwnVenueStep form={form} options={options} forClubAdmin={forClubAdmin} />;
  }
  if (!offers) return children;
  return (
    <YStack gap={16}>
      <OnScreen name="venue">
        <VenueSourceChoice form={form} options={options} />
      </OnScreen>
      {children}
    </YStack>
  );
}
