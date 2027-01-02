import { useState } from 'react';
import { useMutation, useQuery } from '@apollo/client/react';
import { Alert, Stack } from '@mui/material';
import DeleteOutlineIcon from '@mui/icons-material/DeleteOutlineOutlined';
import { DuncitButton } from '@duncit/buttons';
import { useConfirm } from '@duncit/dialogs';
import { VENUE_SMART_FLAGS } from '@duncit/utils';
import { useFloorCopy } from '../common/copy';
import type { SmartFlags } from '../common/flags';
import LoadState from '../common/LoadState';
import { useReread, useSmartHost } from '../common/host';
import { useSmartAction } from '../common/useSmartAction';
import StatusSwitcher from './StatusSwitcher';
import TableAutomations from './TableAutomations';
import TableFormDialog from './TableFormDialog';
import TableHistory from './TableHistory';
import TableOpenOrder from './TableOpenOrder';
import TableQrSection from './TableQrSection';
import TableSummary from './TableSummary';
import { WEB_DELETE_TABLE, WEB_FLOOR_TABLE } from './tables.documents';

interface Props {
  tableId: string;
  isOn: SmartFlags['isOn'];
}

/**
 * One table: what it is (with Edit), its status, its open bill (while POS is
 * on), its QR and what it does on its own (while Table QR is on), its recent
 * activity and Delete.
 */
export default function TableDetailBody({ tableId, isOn }: Readonly<Props>) {
  const { t } = useFloorCopy();
  const reread = useReread();
  const { onNavigate } = useSmartHost();
  const confirm = useConfirm();
  const [editing, setEditing] = useState(false);
  const { data, error, refetch } = useQuery(WEB_FLOOR_TABLE, { variables: { id: tableId }, fetchPolicy: 'cache-and-network' });
  const [remove] = useMutation(WEB_DELETE_TABLE);
  const action = useSmartAction(t, 'venueSmartFloor.detail.deleteFailed', 'deleteTable');
  const table = data?.venueTable;
  const reload = reread(refetch, 'reloadTable');
  const askDelete = async (name: string) => {
    const ok = await confirm({
      title: t('venueSmartFloor.detail.deleteTitle', { vars: { name } }),
      message: t('venueSmartFloor.detail.deleteBody'),
      confirmLabel: t('venueSmartFloor.detail.deleteConfirm'),
      cancelLabel: t('venueSmartFloor.form.cancel'),
      destructive: true,
    });
    if (ok && (await action.run(() => remove({ variables: { id: tableId } })))) onNavigate({ to: 'tables' });
  };
  return (
    <LoadState loading={!table} error={table ? null : error} failedKey="venueSmartFloor.detail.loadFailed" onRetry={reread(refetch, 'table')} testId="table">
      {table ? (
        <Stack spacing={2.5}>
          <TableSummary table={table} monitoringOn={isOn(VENUE_SMART_FLAGS.TABLE_MONITORING)} onEdit={() => setEditing(true)} />
          <StatusSwitcher tableId={table.id} status={table.status} onChanged={reload} />
          {isOn(VENUE_SMART_FLAGS.POS) ? <TableOpenOrder table={table} /> : null}
          {isOn(VENUE_SMART_FLAGS.TABLE_QR) ? (
            <>
              <TableQrSection tableId={table.id} label={table.label} code={table.qr_token} onRotated={reload} />
              <TableAutomations table={table} onSaved={refetch} />
            </>
          ) : null}
          <TableHistory history={table.history} />
          <DuncitButton
            color="error"
            startIcon={<DeleteOutlineIcon />}
            disabled={action.busy}
            aria-label={t('venueSmartFloor.detail.deleteLabel', { vars: { name: table.label } })}
            onClick={() => askDelete(table.label)}
            sx={{ alignSelf: 'flex-start' }}
            data-testid="table-delete"
          >
            {t('venueSmartFloor.detail.delete')}
          </DuncitButton>
          {action.error ? (
            <Alert severity="error" role="alert" data-testid="table-delete-failed">
              {action.error}
            </Alert>
          ) : null}
          {editing ? (
            <TableFormDialog
              venueId={table.venue_id}
              table={table}
              onClose={() => setEditing(false)}
              onSaved={() => {
                setEditing(false);
                reload();
              }}
            />
          ) : null}
        </Stack>
      ) : null}
    </LoadState>
  );
}
