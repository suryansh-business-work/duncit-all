import { useId, type FormEvent, type ReactNode } from 'react';
import { Dialog, DialogContent, DialogTitle } from '@mui/material';

interface Props {
  title: string;
  /** While the form is being sent, the dialog stays until there is an answer. */
  busy?: boolean;
  onClose: () => void;
  children: ReactNode;
}

/** React passes a submit on from a dialog to the form its opener is in, which must not be sent with it. */
const keepInside = (event: FormEvent) => event.stopPropagation();

/** The dialog a form opens in. Rendered only while open, so every opening starts with a fresh form. */
export default function FormDialog({ title, busy = false, onClose, children }: Readonly<Props>) {
  const titleId = useId();
  return (
    <Dialog open onClose={busy ? undefined : onClose} onSubmit={keepInside} fullWidth maxWidth="sm" aria-labelledby={titleId}>
      <DialogTitle id={titleId}>{title}</DialogTitle>
      <DialogContent dividers>{children}</DialogContent>
    </Dialog>
  );
}
