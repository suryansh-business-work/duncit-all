import { useForm, useWatch } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { DialogActions, DialogContent, Stack, Typography } from '@mui/material';
import { useTranslation } from '@duncit/app-settings';
import { DuncitButton } from '@duncit/buttons';
import { RhfTextField } from '@duncit/forms';
import { MAX_REASON, MIN_REASON } from '../../common/reason-form';
import { CONFIRM_WORD, EMPTY_CONFIRM, deleteConfirmSchema, type DeleteConfirmValues } from './delete-confirm.types';

interface Props {
  summary: string;
  busy: boolean;
  onCancel: () => void;
  onConfirm: (values: DeleteConfirmValues) => void | Promise<void>;
}

/** The last step before a deletion: what will go, the word DELETE typed out, and a reason. */
export default function DeleteConfirmForm({ summary, busy, onCancel, onConfirm }: Readonly<Props>) {
  const { t } = useTranslation();
  const { control, handleSubmit } = useForm<DeleteConfirmValues>({
    defaultValues: EMPTY_CONFIRM,
    resolver: zodResolver(
      deleteConfirmSchema({
        wordMismatch: t('analytics.clickstream.delete.wordMismatch', { vars: { word: CONFIRM_WORD } }),
        reasonRequired: t('analytics.clickstream.reason.required', { vars: { min: MIN_REASON } }),
        reasonTooLong: t('analytics.clickstream.reason.tooLong', { vars: { max: MAX_REASON } }),
      })
    ),
    mode: 'onChange',
  });
  const word = useWatch({ control, name: 'word' });
  return (
    <form onSubmit={handleSubmit(onConfirm)} noValidate data-testid="clickstream-delete-confirm-form">
      <DialogContent dividers>
        <Stack spacing={2}>
          <Typography variant="body2">{summary}</Typography>
          <Typography variant="body2" color="error">
            {t('analytics.clickstream.delete.irreversible')}
          </Typography>
          <RhfTextField<DeleteConfirmValues>
            control={control}
            name="word"
            required
            autoComplete="off"
            label={t('analytics.clickstream.delete.typeWord', { vars: { word: CONFIRM_WORD } })}
            slotProps={{ htmlInput: { 'data-testid': 'clickstream-delete-word' } }}
          />
          <RhfTextField<DeleteConfirmValues>
            control={control}
            name="reason"
            required
            multiline
            minRows={2}
            label={t('analytics.clickstream.reason.label')}
            slotProps={{ htmlInput: { 'data-testid': 'clickstream-delete-reason', maxLength: MAX_REASON } }}
          />
        </Stack>
      </DialogContent>
      <DialogActions>
        <DuncitButton onClick={onCancel} disabled={busy}>
          {t('analytics.clickstream.action.cancel')}
        </DuncitButton>
        <DuncitButton type="submit" color="error" variant="contained" loading={busy} disabled={word.trim() !== CONFIRM_WORD} data-testid="clickstream-delete-confirm">
          {t('analytics.clickstream.delete.confirm')}
        </DuncitButton>
      </DialogActions>
    </form>
  );
}
