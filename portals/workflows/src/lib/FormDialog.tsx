import { useId, type ReactNode } from 'react';
import { Dialog, DialogActions, DialogContent, DialogTitle } from '@mui/material';
import { DuncitButton } from '@duncit/buttons';
import { useTranslation } from '@duncit/shell';

interface Props {
  title: string;
  /** The form inside, which the button sends. */
  formId: string;
  submitLabel: string;
  busy: boolean;
  onClose: () => void;
  children: ReactNode;
}

/** A form in a dialog: its name, its fields, Cancel and the button that sends it. */
export default function FormDialog({ title, formId, submitLabel, busy, onClose, children }: Readonly<Props>) {
  const { t } = useTranslation();
  const titleId = useId();
  return (
    <Dialog open onClose={busy ? undefined : onClose} fullWidth maxWidth="sm" aria-labelledby={titleId}>
      <DialogTitle id={titleId}>{title}</DialogTitle>
      <DialogContent>{children}</DialogContent>
      <DialogActions>
        <DuncitButton onClick={onClose} disabled={busy}>
          {t('workflows.common.cancel')}
        </DuncitButton>
        <DuncitButton type="submit" form={formId} variant="contained" disabled={busy}>
          {submitLabel}
        </DuncitButton>
      </DialogActions>
    </Dialog>
  );
}
