import { useMutation } from '@apollo/client/react';
import { Alert, DialogContentText, Stack } from '@mui/material';
import { ConfirmDialog } from '@duncit/dialogs';
import { fireAndForget, logs } from '@duncit/logs';
import { useTranslation } from '@duncit/shell';
import { useWaAction } from '../../components/wa-shared/useWaAction';
import { WA_DELETE_USER_LEADS } from '../tools/whatsapp/whatsappQueries';

interface Props {
  /** Ids to delete; the dialog is open whenever this is non-empty. */
  ids: readonly string[];
  onClose: () => void;
  onDeleted: (count: number) => void;
}

/** Confirm + run a database delete of one or many user leads (MUI, no window.confirm). */
export default function DeleteLeadsDialog({ ids, onClose, onDeleted }: Readonly<Props>) {
  const { t } = useTranslation();
  const { run, saving, error, clearError } = useWaAction('WaLeadsDelete');
  const [del] = useMutation<{ waDeleteUserLeads: number | null }>(WA_DELETE_USER_LEADS);
  const count = ids.length;

  const close = () => {
    clearError();
    onClose();
  };

  const remove = () =>
    run('delete', async () => {
      const res = await del({ variables: { ids: [...ids] } });
      onDeleted(res.data?.waDeleteUserLeads ?? 0);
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
