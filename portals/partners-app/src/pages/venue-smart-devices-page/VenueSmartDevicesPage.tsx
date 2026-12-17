import { useFloorCopy } from '@duncit/venue-smart/common';
import { VenueSmartDevices } from '@duncit/venue-smart/devices';
import SmartFrame from '../venue-smart-common/SmartFrame';
import { useVenueSmartHost } from '../venue-smart-common/useVenueSmartHost';

/** /venues/smart/devices: pair and manage the picked venue's phones and tablets (@duncit/venue-smart/devices). */
export default function VenueSmartDevicesPage() {
  const { t } = useFloorCopy();
  const host = useVenueSmartHost();
  return (
    <SmartFrame title={t('venueSmartWebFloor.nav.devices')} hint={t('venueSmartWebFloor.nav.devicesHint')} testId="venue-smart-devices">
      {(venueId) => <VenueSmartDevices venueId={venueId} {...host} />}
    </SmartFrame>
  );
}
