import { useMemo } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Dialog, DialogActions, DialogContent, DialogContentText, DialogTitle } from '@mui/material';
import { DuncitButton } from '@duncit/buttons';
import { RhfTextField } from '@duncit/forms';
import { makeLearningCommentRemovalSchema, type LearningCommentRemovalValues } from '@duncit/forms/schemas';
import { useTranslation } from '../i18n/useTranslation';

interface Props {
  open: boolean;
  onClose: () => void;
  /** Resolves true when the server removed the comment. */
  onRemove: (reason: string) => Promise<boolean>;
}

/** The form lives inside the dialog, so each opening starts with an empty reason. */
function RemoveReasonForm({ onClose, onRemove }: Readonly<Omit<Props, 'open'>>) {
  const { t } = useTranslation();
  const schema = useMemo(() => makeLearningCommentRemovalSchema(t), [t]);
  const { control, handleSubmit, formState } = useForm<LearningCommentRemovalValues, unknown, LearningCommentRemovalValues>({
    defaultValues: { reason: '' },
    resolver: zodResolver(schema),
  });
  const submit = handleSubmit(async ({ reason }) => {
    if (await onRemove(reason)) onClose();
  });

  return (
    <form onSubmit={submit} noValidate>
      <DialogTitle id="remove-comment-title">{t('learning.comments.removeTitle')}</DialogTitle>
      <DialogContent>
        <DialogContentText sx={{ mb: 2 }}>{t('learning.comments.removeBody')}</DialogContentText>
        <RhfTextField
          control={control}
          name="reason"
          label={t('learning.comments.removeReason')}
          multiline
          minRows={2}
          // eslint-disable-next-line jsx-a11y/no-autofocus -- only inside the box the person just opened (WCAG 2.4.3)
          autoFocus
        />
      </DialogContent>
      <DialogActions>
        <DuncitButton variant="text" onClick={onClose} disabled={formState.isSubmitting}>
          {t('learning.comments.cancel')}
        </DuncitButton>
        <DuncitButton type="submit" color="error" variant="contained" disabled={formState.isSubmitting}>
          {t('learning.comments.removeConfirm')}
        </DuncitButton>
      </DialogActions>
    </form>
  );
}

/** A moderator's reason (optional) before a comment's text is hidden for everyone. */
export default function RemoveCommentDialog({ open, onClose, onRemove }: Readonly<Props>) {
  return (
    <Dialog open={open} onClose={onClose} fullWidth maxWidth="xs" aria-labelledby="remove-comment-title">
      <RemoveReasonForm onClose={onClose} onRemove={onRemove} />
    </Dialog>
  );
}
