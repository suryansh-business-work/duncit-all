import { Alert } from '@mui/material';
import type { BillActions } from '../desk/useBillActions';
import { PickForm, type PickValues } from '../forms/pick';
import type { PosOrder } from '../pos.types';
import { useVenueSmartCopy } from '../shared/copy';
import LoadState from '../shared/LoadState';
import PosDialog from '../shared/PosDialog';
import { useTableOptions } from './useTableOptions';

interface Props {
  venueId: string;
  order: PosOrder;
  actions: BillActions;
  onClose: () => void;
}

/** Move the bill to another table, or off any table. The bill stays open either way. */
export default function MoveTableDialog({ venueId, order, actions, onClose }: Readonly<Props>) {
  const { t } = useVenueSmartCopy();
  const { tables, options, loading, error, onRetry } = useTableOptions(venueId);
  const submit = async (values: PickValues) => {
    if (await actions.moveTable(order, values.value || null)) onClose();
  };
  return (
    <PosDialog open title={t('venueSmartWebPos.move.title', { vars: { no: order.order_no } })} onClose={onClose} testId="move-dialog">
      <LoadState loading={loading} error={error} onRetry={onRetry} testId="move-tables">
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
