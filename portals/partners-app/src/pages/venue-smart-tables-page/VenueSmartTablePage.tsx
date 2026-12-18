import { useParams } from 'react-router';
import { useFloorCopy } from '@duncit/venue-smart/common';
import { VenueSmartTable } from '@duncit/venue-smart/tables';
import DetailFrame from '../venue-smart-common/DetailFrame';
import { useVenueSmartHost } from '../venue-smart-common/useVenueSmartHost';

/** /venues/smart/tables/:id: one table's own page (@duncit/venue-smart/tables). */
export default function VenueSmartTablePage() {
  const { t } = useFloorCopy();
  const { id = '' } = useParams();
  const host = useVenueSmartHost();
  return (
    <DetailFrame
      title={t('venueSmartFloor.detail.title')}
      hint={t('venueSmartWebFloor.nav.tableHint')}
      backTo="/venues/smart/tables"
      backLabel={t('venueSmartWebFloor.nav.backToTables')}
      testId="venue-smart-table"
    >
      <VenueSmartTable tableId={id} {...host} />
    </DetailFrame>
  );
}
