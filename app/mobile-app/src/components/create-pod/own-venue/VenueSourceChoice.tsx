import { XStack } from 'tamagui';
import { NO_DUNCIT_VENUE, type PodVenueSource } from '@duncit/utils';

import type { HostVenueOptions } from '@/hooks/useHostVenueOptions';
import { useTranslation } from '@/hooks/useTranslation';
import { TypeCard } from '../PodTypeCards';
import type { CreatePodForm } from '../create-pod.types';

const DIRTY = { shouldDirty: true } as const;

/** A Duncit booking and the host's own venue cannot both be on one pod. */
function clearDuncitVenue(form: CreatePodForm) {
  form.setValue('venue_id', NO_DUNCIT_VENUE.venue_id, DIRTY);
  form.setValue('venue_slot_id', NO_DUNCIT_VENUE.venue_slot_id, DIRTY);
  form.setValue('venue_space_label', NO_DUNCIT_VENUE.venue_space_label, DIRTY);
  form.setValue('venue_booking_pets', NO_DUNCIT_VENUE.venue_booking_pets, DIRTY);
  form.setValue('venue_offer_model', NO_DUNCIT_VENUE.venue_offer_model, DIRTY);
  form.setValue('venue_offer_rate', NO_DUNCIT_VENUE.venue_offer_rate, DIRTY);
  form.setValue('min_paid_guests_text', NO_DUNCIT_VENUE.min_paid_guests, DIRTY);
  form.setValue('no_of_spots_text', String(NO_DUNCIT_VENUE.no_of_spots), DIRTY);
}

/**
 * A Duncit approved venue or the host's own, each with what Duncit takes from
 * the host there. Nothing is drawn while Finance offers no own-venue rate, so
 * no one is charged a guessed one. mWeb twin: VenueSourceChoice.
 */
export function VenueSourceChoice({
  form,
  options,
}: Readonly<{ form: CreatePodForm; options: HostVenueOptions | null }>) {
  const { t } = useTranslation();
  const source = form.watch('venue_source');
  if (!options?.own_venue_enabled && source !== 'OWN') return null;

  const choose = (next: PodVenueSource) => {
    if (next === source) return;
    form.setValue('venue_source', next, DIRTY);
    form.clearErrors();
    if (next === 'OWN') clearDuncitVenue(form);
  };
  const cut = (pct: number | null | undefined) =>
    pct === null || pct === undefined
      ? ''
      : t('mweb.createPod.ownVenue.commission', { vars: { pct } });

  return (
    <XStack testID="create-pod-venue-source" gap={12} role="radiogroup">
      <TypeCard
        testID="create-pod-venue-source-duncit"
        label={t('mweb.createPod.ownVenue.duncit')}
        caption={cut(options?.duncit_venue_commission_pct)}
        icon="storefront"
        selected={source !== 'OWN'}
        onPress={() => choose('DUNCIT')}
      />
      <TypeCard
        testID="create-pod-venue-source-own"
        label={t('mweb.createPod.ownVenue.own')}
        caption={cut(options?.own_venue_commission_pct)}
        icon="add-location-alt"
        selected={source === 'OWN'}
        onPress={() => choose('OWN')}
      />
    </XStack>
  );
}
