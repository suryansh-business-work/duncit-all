import { useState } from 'react';
import { Alert, DialogContentText } from '@mui/material';
import { ConfirmDialog } from '@duncit/dialogs';
import { useTranslation } from '@duncit/shell';
import { parseApiError } from '@duncit/utils';
import type { CrmReminder } from '../../api/reminders.gql';

interface Props {
  /** The reminder asked about; none keeps the dialog shut. */
  reminder: CrmReminder | null | undefined;
  remove: (id: string) => Promise<unknown>;
  onClose: () => void;
}

/** The yes/no before a reminder is deleted; a refusal stays in the dialog. */
export default function DeleteReminderDialog({ reminder, remove, onClose }: Readonly<Props>) {
  const { t } = useTranslation();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const close = () => {
    setError(null);
    onClose();
  };
  const confirm = async (id: string) => {
    setBusy(true);
    try {
      await remove(id);
      close();
    } catch (err) {
      setError(parseApiError(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <ConfirmDialog
      open={!!reminder}
      title={t('crm.components.deleteReminder')}
      message={
        <>
          <DialogContentText>{t('crm.calendar.deleteMessage', { vars: { title: reminder?.title ?? '' } })}</DialogContentText>
          {error && <Alert severity="error" sx={{ mt: 1 }}>{error}</Alert>}
        </>
      }
      confirmLabel={t('shell.common.delete')}
      destructive
      loading={busy}
      onConfirm={() => reminder && confirm(reminder.id)}
      onClose={close}
    />
  );
}
