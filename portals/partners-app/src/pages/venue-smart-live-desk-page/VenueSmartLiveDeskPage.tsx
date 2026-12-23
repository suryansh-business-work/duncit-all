import { useFloorCopy } from '@duncit/venue-smart/common';
import { VenueSmartLiveDesk } from '@duncit/venue-smart/live-desk';
import SmartFrame from '../venue-smart-common/SmartFrame';
import { useVenueSmartHost } from '../venue-smart-common/useVenueSmartHost';
import { venueLiveServer } from '../venue-smart-common/venueLiveServer';

/** /venues/smart/live-desk: the venue right now (@duncit/venue-smart/live-desk), for the venue the picker chose. */
export default function VenueSmartLiveDeskPage() {
  const { t } = useFloorCopy();
  const host = useVenueSmartHost();
  return (
    <SmartFrame title={t('venueSmartWebFloor.nav.liveDesk')} hint={t('venueSmartWebFloor.nav.liveDeskHint')} testId="venue-smart-live-desk">
      {(venueId) => <VenueSmartLiveDesk venueId={venueId} live={venueLiveServer} {...host} />}
    </SmartFrame>
  );
}
