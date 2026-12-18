import { useQuery } from '@apollo/client/react';
import { Alert, AlertTitle } from '@mui/material';
import { DuncitButton } from '@duncit/buttons';
import { useFloorCopy } from '../common/copy';
import LoadState from '../common/LoadState';
import { useReread, useSmartHost } from '../common/host';
import { WEB_ZONE_TABLES, type CameraDetail } from './cameras.documents';
import TableZonesEditor from './TableZonesEditor';

/** A tables camera's zones: the editor over the venue's tables, or why it cannot open (tables off, or none yet). */
export default function ZonesSection({ camera, tablesOn }: Readonly<{ camera: CameraDetail; tablesOn: boolean }>) {
  const { t } = useFloorCopy();
  const reread = useReread();
  const { onNavigate } = useSmartHost();
  const { data, error, refetch } = useQuery(WEB_ZONE_TABLES, { variables: { venue_id: camera.venue_id }, skip: !tablesOn, fetchPolicy: 'cache-and-network' });
  if (!tablesOn) {
    return (
      <Alert severity="info" data-testid="camera-zones-off">
        <AlertTitle>{t('venueSmartCameras.cameras.zones.tablesOff')}</AlertTitle>
        {t('venueSmart.off.body')}
      </Alert>
    );
  }
  const tables = data?.venueTables.tables;
  const list = tables ?? [];
  const [first] = list;
  return (
    <LoadState loading={!tables} error={tables ? null : error} failedKey="venueSmartCameras.common.loadFailed" onRetry={reread(refetch, 'zoneTables')} testId="camera-zone-tables">
      {first ? (
        <TableZonesEditor camera={camera} first={first} tables={list} />
      ) : (
        <Alert
          severity="info"
          data-testid="camera-zones-no-tables"
          action={
            <DuncitButton onClick={() => onNavigate({ to: 'tables' })} color="inherit" size="small">
              {t('venueSmartWebFloor.nav.tables')}
            </DuncitButton>
          }
        >
          <AlertTitle>{t('venueSmartCameras.cameras.zones.noTables')}</AlertTitle>
          {t('venueSmartCameras.cameras.zones.noTablesHint')}
        </Alert>
      )}
    </LoadState>
  );
}
