import { useId } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Alert, Dialog, DialogActions, DialogContent, DialogContentText, DialogTitle, Stack } from '@mui/material';
import { DuncitButton } from '@duncit/buttons';
import { RhfTextField } from '@duncit/forms';
import { makeHrNoteSchema } from '@duncit/forms/schemas';
import { HR_PAYROLL_LIMITS } from '@duncit/utils';
import { useTranslation } from '@duncit/app-settings';
import type { PayrollNoteFormProps, PayrollNoteValues } from './payroll-note.types';

/**
 * A payroll decision that carries a note: sending a run back to HR (note
 * required) and paying a salary HR held (note optional). The dialog says what
 * will happen before anything is sent — it IS the confirmation step, so the
 * request only leaves on its own button. Mounted only while asked for, so
 * each attempt starts empty.
 */
export default function PayrollNoteForm({
  title,
  message,
  label,
  hint,
  required,
  confirmLabel,
  confirmColor = 'primary',
  busy,
  errorMessage,
  onClose,
  onSubmit,
}: Readonly<PayrollNoteFormProps>) {
  const { t } = useTranslation();
  const titleId = useId();
  const messageId = useId();
  const { control, handleSubmit } = useForm<PayrollNoteValues>({
    defaultValues: { note: '' },
    resolver: zodResolver(makeHrNoteSchema(t, required)),
  });

  return (
    <Dialog
      open
      onClose={busy ? undefined : onClose}
      fullWidth
      maxWidth="sm"
      aria-labelledby={titleId}
      aria-describedby={messageId}
    >
      <DialogTitle id={titleId}>{title}</DialogTitle>
      <form noValidate onSubmit={handleSubmit((values) => onSubmit(values))}>
        <DialogContent dividers>
          <Stack spacing={2}>
            <DialogContentText id={messageId} component="div">
              {message}
            </DialogContentText>
            {errorMessage ? <Alert severity="error">{errorMessage}</Alert> : null}
            <RhfTextField
              control={control}
              name="note"
              label={label}
              hint={hint}
              required={required}
              multiline
              minRows={3}
              slotProps={{ htmlInput: { maxLength: HR_PAYROLL_LIMITS.noteMax } }}
            />
          </Stack>
        </DialogContent>
        <DialogActions>
          <DuncitButton onClick={onClose} disabled={busy}>
            {t('shell.common.cancel')}
          </DuncitButton>
          <DuncitButton type="submit" variant="contained" color={confirmColor} loading={busy}>
            {confirmLabel}
          </DuncitButton>
        </DialogActions>
      </form>
    </Dialog>
  );
}
