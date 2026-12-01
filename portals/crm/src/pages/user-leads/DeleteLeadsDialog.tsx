import { useMutation } from '@apollo/client/react';
import { Alert, DialogContentText, Stack } from '@mui/material';
import { ConfirmDialog } from '@duncit/dialogs';
import { fireAndForget, logs } from '@duncit/logs';
import { useTranslation } from '@duncit/shell';
import type { WaSelection } from '@duncit/utils';
import { useWaAction } from '../../components/wa-shared/useWaAction';
import { WA_DELETE_SELECTED_USER_LEADS, WA_DELETE_USER_LEADS } from '../tools/whatsapp/whatsappQueries';

/** A row range or every matching lead, with how many that is. */
export interface DeleteRows {
  selection: WaSelection;
  count: number;
}

interface Props {
  /** Ids to delete; the dialog is open whenever this is non-empty, or `rows` is given. */
  ids: readonly string[];
  rows?: DeleteRows | null;
  onClose: () => void;
  onDeleted: (count: number) => void;
}

/** Confirm + run a database delete of one or many user leads (MUI, no window.confirm). */
export default function DeleteLeadsDialog({ ids, rows, onClose, onDeleted }: Readonly<Props>) {
  const { t } = useTranslation();
  const { run, saving, error, clearError } = useWaAction('WaLeadsDelete');
  const [del] = useMutation<{ waDeleteUserLeads: number | null }>(WA_DELETE_USER_LEADS);
  const [delSelected] = useMutation<{ waDeleteSelectedUserLeads: number }>(WA_DELETE_SELECTED_USER_LEADS);
  const count = rows ? rows.count : ids.length;

  const close = () => {
    clearError();
    onClose();
  };

  const deleted = async (): Promise<number> => {
    if (rows) {
      const res = await delSelected({ variables: { selection: rows.selection, expected: rows.count } });
      return res.data?.waDeleteSelectedUserLeads ?? 0;
    }
    const res = await del({ variables: { ids: [...ids] } });
    return res.data?.waDeleteUserLeads ?? 0;
  };

  const remove = () =>
    run('delete', async () => {
      onDeleted(await deleted());
      close();
    });

  return (
    <ConfirmDialog
      open={count > 0}
      destructive
      title={t('crmWaLeads.remove.title', { count })}
      message={
        <Stack spacing={1.5}>
          <DialogContentText>{t('crmWaLeads.remove.body', { count })}</DialogContentText>
          {error && <Alert severity="error">{error}</Alert>}
        </Stack>
      }
      confirmLabel={t('shell.common.delete')}
      busyLabel={t('shell.common.deleting')}
      loading={saving}
      onClose={close}
      onConfirm={() => fireAndForget(remove(), logs.portal.crm, 'WaLeadsDelete', 'delete')}
    />
  );
}
