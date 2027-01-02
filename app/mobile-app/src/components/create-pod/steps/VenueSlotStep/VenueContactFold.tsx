import { MapEmbed } from '@/components/MapEmbed';
import { useTranslation } from '@/hooks/useTranslation';
import { MoreOptionsSection } from '../../MoreOptionsSection';
import { VenueContactCard } from '../../VenueContactCard';
import type { CreatePodVenue } from '../../create-pod.types';
import { venueMapQuery } from './venueSpaces';

/** The picked venue's contact and map behind one row, so the step shows only
 * what has to be chosen. */
export function VenueContactFold({ venue }: Readonly<{ venue: CreatePodVenue }>) {
  const { t } = useTranslation();
  return (
    <MoreOptionsSection
      testID="create-pod-venue-contact-fold"
      title={t('mweb.createPod.venueContact')}
      hint={`${t('mweb.createPod.callVenue')} · ${t('mweb.createPod.getDirections')}`}
    >
      <VenueContactCard venue={venue} />
      <MapEmbed query={venueMapQuery(venue)} height={200} />
    </MoreOptionsSection>
  );
}
