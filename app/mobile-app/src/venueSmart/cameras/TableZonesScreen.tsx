import { useCallback } from 'react';
import { useNavigation, useRoute, type RouteProp } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { anyVenueCameraOn } from '@duncit/utils';

import { EmptyState } from '@/components/EmptyState';
import { graphqlRequest } from '@/services/graphql.client';
import { useTranslation } from '@/hooks/useTranslation';
import type { RootStackParamList } from '@/navigation/types';

import { LoadStates } from '../devices/LoadStates';
import { useVenueSmartLoad } from '../devices/useVenueSmartLoad';
import { VenueSmartPage } from '../devices/VenueSmartPage';
import { useVenueSmartFlags } from '../shared/useVenueSmartFlags';
import { useReloadOnReturn } from '../tables/useFloorQuery';
import { VenueSmartZoneTablesDocument } from './queries';
import { useCamera } from './useCameras';
import { ZoneEditor, type ZoneTable } from './ZoneEditor';

/** The venue's tables, for the zone editor to pick from. */
function useZoneTables(venueId: string) {
  const fetcher = useCallback(
    async () =>
      (await graphqlRequest(VenueSmartZoneTablesDocument, { venue_id: venueId }, { auth: true }))
        .venueTables.tables,
    [venueId],
  );
  return useVenueSmartLoad<readonly ZoneTable[]>(fetcher, 'loadZoneTables');
}

function ZonesBody({ id, venueId }: Readonly<{ id: string; venueId: string }>) {
  const { t } = useTranslation();
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const camera = useCamera(id);
  const tables = useZoneTables(venueId);
  useReloadOnReturn(tables.retry);
  const list = tables.data ?? [];
  const [first] = list;
  if (tables.off) {
    return (
      <EmptyState
        testID="venue-smart-zones-tables-off"
        icon="table-restaurant"
        title={t('venueSmartCameras.cameras.zones.tablesOff')}
        hint={t('venueSmart.off.body')}
      />
    );
  }
  return (
    <LoadStates state={camera} testID="venue-smart-zones-camera">
      <LoadStates state={tables} testID="venue-smart-zones-tables">
        {camera.data && first ? (
          <ZoneEditor
            camera={camera.data}
            first={first}
            tables={list}
            onDone={() => navigation.goBack()}
          />
        ) : (
          <EmptyState
            testID="venue-smart-zones-no-tables"
            icon="table-restaurant"
            title={t('venueSmartCameras.cameras.zones.noTables')}
            hint={t('venueSmartCameras.cameras.zones.noTablesHint')}
            actionLabel={t('venueSmartCameras.cameras.zones.addTables')}
            actionTestID="venue-smart-zones-add-tables"
            onAction={() => navigation.navigate('VenueSmartFloor')}
          />
        )}
      </LoadStates>
    </LoadStates>
  );
}

/** Venue Smart: which tables a table camera watches — a box around each on the picture. */
export function TableZonesScreen() {
  const { t } = useTranslation();
  const isOn = useVenueSmartFlags();
  const { params } = useRoute<RouteProp<RootStackParamList, 'VenueSmartTableZones'>>();
  return (
    <VenueSmartPage
      title={t('venueSmartCameras.cameras.zones.title')}
      testID="venue-smart-table-zones-screen"
      on={anyVenueCameraOn(isOn)}
    >
      {(venueId) => <ZonesBody id={params.id} venueId={venueId} />}
    </VenueSmartPage>
  );
}
