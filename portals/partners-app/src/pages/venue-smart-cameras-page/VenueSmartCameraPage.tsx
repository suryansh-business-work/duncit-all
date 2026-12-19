import { useParams } from 'react-router';
import { useFloorCopy } from '@duncit/venue-smart/common';
import { VenueSmartCamera } from '@duncit/venue-smart/cameras';
import DetailFrame from '../venue-smart-common/DetailFrame';
import { useVenueSmartHost } from '../venue-smart-common/useVenueSmartHost';
import { venueLiveServer } from '../venue-smart-common/venueLiveServer';

/** /venues/smart/cameras/:id: one camera's own page (@duncit/venue-smart/cameras). */
export default function VenueSmartCameraPage() {
  const { t } = useFloorCopy();
  const { id = '' } = useParams();
  const host = useVenueSmartHost();
  return (
    <DetailFrame
      title={t('venueSmartCameras.cameras.detail.title')}
      hint={t('venueSmartWebFloor.nav.cameraHint')}
      backTo="/venues/smart/cameras"
      backLabel={t('venueSmartWebFloor.nav.backToCameras')}
      testId="venue-smart-camera"
    >
      <VenueSmartCamera cameraId={id} live={venueLiveServer} {...host} />
    </DetailFrame>
  );
}
