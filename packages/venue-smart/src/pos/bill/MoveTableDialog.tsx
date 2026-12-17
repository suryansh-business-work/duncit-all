import { useQuery } from '@apollo/client/react';
import { Alert } from '@mui/material';
import type { BillActions } from '../desk/useBillActions';
import { PickForm, type PickValues } from '../forms/pick';
import { POS_TABLES } from '../pos.documents';
import type { PosOrder } from '../pos.types';
import { useVenueSmartCopy } from '../shared/copy';
import LoadState from '../shared/LoadState';
import { useReread } from '../../common/host';
import PosDialog from '../shared/PosDialog';

interface Props {
  venueId: string;
  order: PosOrder;
  actions: BillActions;
  onClose: () => void;
}

/** Move the bill to another table, or off any table. The bill stays open either way. */
export default function MoveTableDialog({ venueId, order, actions, onClose }: Readonly<Props>) {
  const { t } = useVenueSmartCopy();
  const reread = useReread();
  const { data, error, refetch } = useQuery(POS_TABLES, { variables: { venue_id: venueId }, fetchPolicy: 'cache-and-network' });
  const tables = (data?.venueTables.tables ?? []).filter((table) => table.active);
  const options = [{ value: '', label: t('venueSmartWebPos.move.noTable') }, ...tables.map((table) => ({ value: table.id, label: table.label }))];
  const submit = async (values: PickValues) => {
    if (await actions.moveTable(order, values.value || null)) onClose();
  };
  return (
    <PosDialog open title={t('venueSmartWebPos.move.title', { vars: { no: order.order_no } })} onClose={onClose} testId="move-dialog">
      <LoadState loading={!data} error={data ? null : error} onRetry={reread(refetch, 'pos.tables')} testId="move-tables">
        {tables.length === 0 ? <Alert severity="info">{t('venueSmartWebPos.move.noTables')}</Alert> : null}
        <PickForm
          label={t('venueSmartWebPos.move.table')}
          options={options}
          initial={tables.find((table) => table.id === order.table_id)?.id ?? ''}
          allowNone
          requiredMessage={t('venueSmartWebPos.move.table')}
          submitLabel={t('venueSmartWebPos.move.confirm')}
          testId="move"
          onSubmit={submit}
          onCancel={onClose}
        />
      </LoadState>
    </PosDialog>
  );
}
