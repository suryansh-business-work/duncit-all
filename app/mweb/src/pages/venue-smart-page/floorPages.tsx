import { useParams } from 'react-router';
import { useFloorCopy } from '@duncit/venue-smart/common';
import { VenueSmartCamera, VenueSmartCameras } from '@duncit/venue-smart/cameras';
import { VenueSmartDevices } from '@duncit/venue-smart/devices';
import { VenueSmartInsights } from '@duncit/venue-smart/insights';
import { VenueSmartLiveDesk } from '@duncit/venue-smart/live-desk';
import { useReputationCopy, VenueSmartReputation } from '@duncit/venue-smart/reputation';
import { VenueSmartTable, VenueSmartTables } from '@duncit/venue-smart/tables';
import { useTabParamValue } from '@duncit/tabs';
import DateField from '../../components/DateField';
import DetailFrame from './DetailFrame';
import SmartFrame from './SmartFrame';
import { useVenueSmartHost } from './useVenueSmartHost';
import { venueLiveServer } from './venueLiveServer';

/** /venues/smart/live-desk: the picked venue right now — guests, tables, the live camera, sales and waiting orders (@duncit/venue-smart/live-desk). */
export function VenueSmartLiveDeskPage() {
  const { t } = useFloorCopy();
  const host = useVenueSmartHost();
  return (
    <SmartFrame option="smart-live-desk" info={t('venueSmartWebFloor.nav.liveDeskHint')}>
      {(venueId) => <VenueSmartLiveDesk venueId={venueId} live={venueLiveServer} {...host} />}
    </SmartFrame>
  );
}

/** /venues/smart/tables: the picked venue's floor plan (@duncit/venue-smart/tables). */
export function VenueSmartTablesPage() {
  const { t } = useFloorCopy();
  const host = useVenueSmartHost();
  return (
    <SmartFrame option="smart-tables" info={t('venueSmartWebFloor.nav.tablesHint')}>
      {(venueId) => <VenueSmartTables venueId={venueId} {...host} />}
    </SmartFrame>
  );
}

/** /venues/smart/tables/:id: one table's own page (@duncit/venue-smart/tables). */
export function VenueSmartTablePage() {
  const { t } = useFloorCopy();
  const { id = '' } = useParams();
  const host = useVenueSmartHost();
  return (
    <DetailFrame title={t('venueSmartFloor.detail.title')} info={t('venueSmartWebFloor.nav.tableHint')} backTo="/venues/smart/tables" testId="venue-smart-table">
      <VenueSmartTable tableId={id} {...host} />
    </DetailFrame>
  );
}

/** /venues/smart/devices: pair and manage the picked venue's phones and tablets (@duncit/venue-smart/devices). */
export function VenueSmartDevicesPage() {
  const { t } = useFloorCopy();
  const host = useVenueSmartHost();
  return (
    <SmartFrame option="smart-devices" info={t('venueSmartWebFloor.nav.devicesHint')}>
      {(venueId) => <VenueSmartDevices venueId={venueId} {...host} />}
    </SmartFrame>
  );
}

/** /venues/smart/cameras: the picked venue's cameras (@duncit/venue-smart/cameras). */
export function VenueSmartCamerasPage() {
  const { t } = useFloorCopy();
  const host = useVenueSmartHost();
  return (
    <SmartFrame option="smart-cameras" info={t('venueSmartWebFloor.nav.camerasHint')}>
      {(venueId) => <VenueSmartCameras venueId={venueId} live={venueLiveServer} {...host} />}
    </SmartFrame>
  );
}

/** /venues/smart/cameras/:id: one camera's own page (@duncit/venue-smart/cameras). */
export function VenueSmartCameraPage() {
  const { t } = useFloorCopy();
  const { id = '' } = useParams();
  const host = useVenueSmartHost();
  return (
    <DetailFrame title={t('venueSmartCameras.cameras.detail.title')} info={t('venueSmartWebFloor.nav.cameraHint')} backTo="/venues/smart/cameras" testId="venue-smart-camera">
      <VenueSmartCamera cameraId={id} live={venueLiveServer} {...host} />
    </DetailFrame>
  );
}

/** /venues/smart/insights: visitors and table use over a period (@duncit/venue-smart/insights), with mWeb's own date picker. */
export function VenueSmartInsightsPage() {
  const { t } = useFloorCopy();
  const host = useVenueSmartHost();
  return (
    <SmartFrame option="smart-insights" info={t('venueSmartWebFloor.nav.insightsHint')}>
      {(venueId) => <VenueSmartInsights venueId={venueId} DateField={DateField} {...host} />}
    </SmartFrame>
  );
}

/** /venues/smart/reputation: Reviews & ratings for the picked venue (@duncit/venue-smart/reputation); its section lives in the URL. */
export function VenueSmartReputationPage() {
  const { t } = useReputationCopy();
  const host = useVenueSmartHost();
  const sectionTab = useTabParamValue();
  return (
    <SmartFrame option="smart-reputation" info={t('venueReputation.hint')}>
      {(venueId) => <VenueSmartReputation venueId={venueId} {...host} sectionTab={sectionTab} />}
    </SmartFrame>
  );
}
