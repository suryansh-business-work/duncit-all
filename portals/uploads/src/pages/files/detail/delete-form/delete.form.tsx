import { useMemo } from 'react';
import { useForm, type Resolver } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Alert, DialogActions, DialogContent, DialogContentText, Stack } from '@mui/material';
import { DuncitButton } from '@duncit/buttons';
import { RhfTextField } from '@duncit/forms';
import { useTranslation } from '@duncit/shell';
import { DELETE_REASON_LIMITS, deleteFormDefaults, makeDeleteSchema, type DeleteFormOutput, type DeleteFormValues } from './delete.types';

export interface DeleteFormProps {
  fileName: string;
  deleting: boolean;
  /** The server's answer when it refused the delete. */
  errorMessage: string | null;
  onCancel: () => void;
  onSubmit: (reason: string) => void;
}

/** Why this file is being deleted — required, and kept in the file's history. */
export default function DeleteForm({ fileName, deleting, errorMessage, onCancel, onSubmit }: Readonly<DeleteFormProps>) {
  const { t } = useTranslation();
  const schema = useMemo(() => makeDeleteSchema(t), [t]);
  const { control, handleSubmit } = useForm<DeleteFormValues, unknown, DeleteFormOutput>({
    defaultValues: deleteFormDefaults,
    resolver: zodResolver(schema) as Resolver<DeleteFormValues, unknown, DeleteFormOutput>,
    mode: 'onTouched',
  });

  return (
    <form onSubmit={handleSubmit((values) => onSubmit(values.reason))} noValidate>
      <DialogContent>
        <Stack spacing={2}>
          <DialogContentText>{t('uploads.delete.message', { vars: { name: fileName } })}</DialogContentText>
          {errorMessage ? <Alert severity="error">{errorMessage}</Alert> : null}
          <RhfTextField
            control={control}
            name="reason"
            label={t('uploads.delete.reason')}
            hint={t('uploads.delete.reasonHint')}
            required
            multiline
            minRows={2}
            slotProps={{ htmlInput: { maxLength: DELETE_REASON_LIMITS.max } }}
          />
        </Stack>
      </DialogContent>
      <DialogActions>
        <DuncitButton onClick={onCancel} disabled={deleting}>
          {t('uploads.delete.cancel')}
        </DuncitButton>
        <DuncitButton type="submit" color="error" variant="contained" disabled={deleting} data-testid="uploads-delete-confirm">
          {deleting ? t('uploads.delete.deleting') : t('uploads.delete.confirm')}
        </DuncitButton>
      </DialogActions>
    </form>
  );
}
