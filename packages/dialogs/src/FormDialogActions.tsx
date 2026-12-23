import { DialogActions } from '@mui/material';
import { DuncitButton } from '@duncit/buttons';
import { useTranslation } from './i18n';

export interface FormDialogActionsProps {
  /** Closes the dialog without saving. */
  onCancel: () => void;
  /** While the form is being saved: both buttons are disabled and Save shows its spinner. */
  submitting?: boolean;
  /** Defaults to the shared `Save` copy in the reader's language. */
  submitLabel?: string;
  /** Defaults to the shared `Cancel` copy in the reader's language. */
  cancelLabel?: string;
}

/**
 * The Cancel + Save footer of a form dialog. Save is the form's submit button,
 * so put this inside the `<form>` that wraps the dialog content.
 */
export function FormDialogActions({ onCancel, submitting = false, submitLabel, cancelLabel }: Readonly<FormDialogActionsProps>) {
  const { t } = useTranslation();
  return (
    <DialogActions>
      <DuncitButton onClick={onCancel} disabled={submitting}>
        {cancelLabel ?? t('shell.common.cancel')}
      </DuncitButton>
      <DuncitButton type="submit" variant="contained" loading={submitting} disabled={submitting}>
        {submitLabel ?? t('shell.common.save')}
      </DuncitButton>
    </DialogActions>
  );
}
