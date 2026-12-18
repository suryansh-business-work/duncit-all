import { useQuery } from '@apollo/client/react';
import { venuePosTableLabel } from '@duncit/utils';
import { useReread } from '../../common/host';
import { POS_TABLES } from '../pos.documents';
import { useVenueSmartCopy } from '../shared/copy';

/** "No table" and the venue's tables in use, each with its floor, seats and status, as a select takes them. */
export function useTableOptions(venueId: string) {
  const { t } = useVenueSmartCopy();
  const reread = useReread();
  const { data, error, refetch } = useQuery(POS_TABLES, { variables: { venue_id: venueId }, fetchPolicy: 'cache-and-network' });
  const tables = (data?.venueTables.tables ?? []).filter((table) => table.active);
  return {
    tables,
    options: [{ value: '', label: t('venueSmartWebPos.move.noTable') }, ...tables.map((table) => ({ value: table.id, label: venuePosTableLabel(t, table) }))],
    loading: !data,
    error: data ? null : error,
    onRetry: reread(refetch, 'pos.tables'),
  };
}
