import { useMutation } from '@apollo/client/react';
import { Dialog, DialogContent, DialogTitle, Divider, Stack } from '@mui/material';
import DeleteIcon from '@mui/icons-material/Delete';
import { DuncitButton } from '@duncit/buttons';
import { notify, useConfirm } from '@duncit/dialogs';
import { parseApiError } from '@duncit/utils';
import { useTranslation } from '@duncit/app-settings';
import { ManualTaskForm, type ManualTaskValues } from '../manual-task-form';
import { ManualTaskCloseForm } from '../manual-task-close-form';
import type { SocialAccount } from '../queries';
import ManualTaskDetails from './ManualTaskDetails';
import { CREATE_SOCIAL_MANUAL_TASK, DELETE_SOCIAL_MANUAL_TASK, SET_SOCIAL_MANUAL_TASK_STATUS, type ManualTaskStatus, type SocialManualTask } from './manualTasks.queries';

interface Props {
  /** Open with a task to work it, with `null` to write one; closed when undefined. */
  task: SocialManualTask | null | undefined;
  accounts: readonly SocialAccount[];
  canDelete: boolean;
  onClose: () => void;
  /** After a change, so the table reads again. */
  onChanged: () => void;
}

/** Write a manual task, or mark one done, skipped or open again; the server's refusal is shown as it worded it. */
export default function ManualTaskDialog({ task, accounts, canDelete, onClose, onChanged }: Readonly<Props>) {
  const { t } = useTranslation();
  const confirm = useConfirm();
  const [createMut] = useMutation(CREATE_SOCIAL_MANUAL_TASK);
  const [statusMut] = useMutation(SET_SOCIAL_MANUAL_TASK_STATUS);
  const [deleteMut] = useMutation(DELETE_SOCIAL_MANUAL_TASK);

  const run = async (work: () => Promise<unknown>, message: string) => {
    try {
      await work();
      notify(message, 'success');
      onChanged();
      onClose();
    } catch (error) {
      notify(parseApiError(error), 'error');
    }
  };

  const create = (input: ManualTaskValues) => run(() => createMut({ variables: { input } }), t('marketing.socialTasks.created'));
  const setStatus = (id: string) => (status: ManualTaskStatus, note: string) =>
    run(() => statusMut({ variables: { id, status, note: note || null } }), t('marketing.socialTasks.updated'));
  const remove = async (id: string) => {
    const ok = await confirm({
      title: t('marketing.socialTasks.deleteTitle'),
      message: t('marketing.socialTasks.deleteBody'),
      confirmLabel: t('shell.common.delete'),
      destructive: true,
    });
    if (ok) await run(() => deleteMut({ variables: { id } }), t('marketing.socialTasks.deleted'));
  };

  return (
    <Dialog open={task !== undefined} onClose={onClose} fullWidth maxWidth="sm" aria-labelledby="manual-task-dialog-title">
      <DialogTitle id="manual-task-dialog-title">{task ? t('marketing.socialTasks.titleTask') : t('marketing.socialTasks.titleNew')}</DialogTitle>
      <DialogContent>
        {task === null && <ManualTaskForm accounts={accounts} onSubmit={create} onCancel={onClose} />}
        {task && (
          <Stack spacing={2}>
            <ManualTaskDetails task={task} />
            <Divider />
            <ManualTaskCloseForm key={task.id} status={task.status} onSubmit={setStatus(task.id)} />
            {canDelete && (
              <Stack direction="row">
                <DuncitButton color="error" startIcon={<DeleteIcon />} onClick={() => remove(task.id)} data-testid="manual-task-delete">
                  {t('shell.common.delete')}
                </DuncitButton>
              </Stack>
            )}
          </Stack>
        )}
      </DialogContent>
    </Dialog>
  );
}
