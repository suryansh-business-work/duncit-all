import { useFloorCopy } from '@duncit/venue-smart/common';
import { VenueSmartCameras } from '@duncit/venue-smart/cameras';
import SmartFrame from '../venue-smart-common/SmartFrame';
import { useVenueSmartHost } from '../venue-smart-common/useVenueSmartHost';
import { venueLiveServer } from '../venue-smart-common/venueLiveServer';

/** /venues/smart/cameras: the picked venue's cameras (@duncit/venue-smart/cameras). */
export default function VenueSmartCamerasPage() {
  const { t } = useFloorCopy();
  const host = useVenueSmartHost();
  return (
    <SmartFrame title={t('venueSmartWebFloor.nav.cameras')} hint={t('venueSmartWebFloor.nav.camerasHint')} testId="venue-smart-cameras">
      {(venueId) => <VenueSmartCameras venueId={venueId} live={venueLiveServer} {...host} />}
    </SmartFrame>
  );
}
