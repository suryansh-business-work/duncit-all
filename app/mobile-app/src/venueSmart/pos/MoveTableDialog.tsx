import { useEffect, useState } from 'react';

import { fireAndForget } from '@/utils/fire-and-forget';
import { useTranslation } from '@/hooks/useTranslation';

import { ActionDialog, type BillActionProps } from './ActionDialog';
import { VsPosMoveTableDocument } from './mutations';
import { NO_TABLE, TablePicker } from './TablePicker';
import { usePosRequest } from './usePosRequest';

/** Move the bill to another table, or off any table. */
export function MoveTableDialog({
  open,
  venueId,
  bill,
  write,
  onClose,
  onDone,
}: Readonly<BillActionProps & { venueId: string }>) {
  const { t } = useTranslation();
  const request = usePosRequest();
  const current = bill.table_id ?? NO_TABLE;
  const [tableId, setTableId] = useState(current);

  useEffect(() => {
    if (open) setTableId(current);
  }, [open, current]);

  const move = () => {
    const table = tableId === NO_TABLE ? null : tableId;
    return write.run(
      `move:${bill.id}:${bill.version}:${tableId}`,
      (opId) =>
        request(VsPosMoveTableDocument, {
          input: { order_id: bill.id, client_op_id: opId, table_id: table },
        }),
      (data) => onDone(data.moveVenuePosOrderTable),
    );
  };

  return (
    <ActionDialog
      open={open}
      onClose={onClose}
      testID="pos-move"
      title={t('venueSmartPos.move.title')}
      confirmLabel={t('venueSmartPos.move.confirm')}
      onConfirm={() => fireAndForget(move())}
      busy={write.busy !== null}
      error={write.error}
      disabled={tableId === current}
    >
      {open ? <TablePicker venueId={venueId} value={tableId} onChange={setTableId} /> : null}
    </ActionDialog>
  );
}
