import { useFloorCopy } from '@duncit/venue-smart/common';
import { VenueSmartTables } from '@duncit/venue-smart/tables';
import SmartFrame from '../venue-smart-common/SmartFrame';
import { useVenueSmartHost } from '../venue-smart-common/useVenueSmartHost';

/** /venues/smart/tables: the picked venue's floor plan (@duncit/venue-smart/tables). */
export default function VenueSmartTablesPage() {
  const { t } = useFloorCopy();
  const host = useVenueSmartHost();
  return (
    <SmartFrame title={t('venueSmartWebFloor.nav.tables')} hint={t('venueSmartWebFloor.nav.tablesHint')} testId="venue-smart-tables">
      {(venueId) => <VenueSmartTables venueId={venueId} {...host} />}
    </SmartFrame>
  );
}
