import { zodResolver } from '@hookform/resolvers/zod';
import { Alert, Dialog, DialogContent, DialogTitle, Stack, TextField } from '@mui/material';
import { FormDialogActions } from '@duncit/dialogs';
import { isDatabaseCopyName } from '@duncit/regex';
import { useTranslation } from '@duncit/shell';
import { useForm } from 'react-hook-form';
import { z } from 'zod';

interface Props {
  /** The backup to copy; null for the live database. */
  backup: string | null;
  busy: boolean;
  onClose: () => void;
  onConfirm: (name: string, backup: string | null) => void;
}

/** Asks what the copy should be called. */
export default function ClonePostgresDialog({ backup, busy, onClose, onConfirm }: Readonly<Props>) {
  const { t } = useTranslation();
  const schema = z.object({ name: z.string().trim().refine(isDatabaseCopyName, t('tech.postgres.cloneNameError')) });
  const { register, handleSubmit, formState } = useForm({ resolver: zodResolver(schema), defaultValues: { name: '' } });
  const wrong = formState.errors.name?.message;

  return (
    <Dialog open onClose={busy ? undefined : onClose} maxWidth="sm" fullWidth>
      <form onSubmit={handleSubmit(({ name }) => onConfirm(name, backup))} noValidate>
        <DialogTitle>{t('tech.postgres.cloneTitle')}</DialogTitle>
        <DialogContent>
          <Stack spacing={2}>
            <Alert severity="info">{backup ? t('tech.postgres.cloneBackup', { vars: { file: backup } }) : t('tech.postgres.cloneLive')}</Alert>
            <TextField
              {...register('name')}
              label={t('tech.postgres.cloneName')}
              error={!!wrong}
              helperText={wrong ?? t('tech.postgres.cloneNameHint')}
              autoComplete="off"
              autoFocus
              fullWidth
            />
          </Stack>
        </DialogContent>
        <FormDialogActions onCancel={onClose} submitting={busy} submitLabel={t('tech.postgres.cloneConfirm')} cancelLabel={t('tech.postgres.cancel')} />
      </form>
    </Dialog>
  );
}
