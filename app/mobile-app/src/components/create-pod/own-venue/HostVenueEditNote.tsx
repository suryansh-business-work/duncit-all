import { XStack, YStack } from 'tamagui';

import { DuncitButton } from '@/components/DuncitButton';
import { WarningBanner } from '@/components/WarningBanner';
import { useTranslation } from '@/hooks/useTranslation';
import type { CreatePodForm } from '../create-pod.types';

/** Club Admin editing a pod at its host's own venue: the venue is the host's to
 * describe, so it is named, not edited — and may be moved to a Duncit venue.
 * mWeb twin: the shared pod editor's HostVenueNote. */
export function HostVenueEditNote({ form }: Readonly<{ form: CreatePodForm }>) {
  const { t } = useTranslation();
  return (
    <YStack gap={10}>
      <WarningBanner
        testID="host-venue-edit-note"
        text={t('mweb.createPod.ownVenue.adminNote', {
          vars: { name: form.watch('own_venue_name') },
        })}
      />
      <XStack>
        <DuncitButton
          testID="host-venue-edit-move"
          label={t('mweb.createPod.ownVenue.moveToDuncit')}
          onPress={() => form.setValue('venue_source', 'DUNCIT', { shouldDirty: true })}
          variant="outline"
          tone="neutral"
          size="sm"
        />
      </XStack>
    </YStack>
  );
}
