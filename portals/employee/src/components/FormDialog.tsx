import type { ReactNode } from 'react';
import { Dialog, DialogContent, DialogTitle } from '@mui/material';

interface Props {
  open: boolean;
  title: string;
  onClose: () => void;
  /** Id of the text that says what the dialog is about, when there is one. */
  describedBy?: string;
  children: ReactNode;
}

/**
 * The dialog every Employee console form opens in. MUI unmounts a closed
 * dialog's content, so the form inside starts fresh — and mints a fresh
 * request id — on every opening.
 */
export default function FormDialog({ open, title, onClose, describedBy, children }: Readonly<Props>) {
  return (
    <Dialog open={open} onClose={onClose} fullWidth maxWidth="sm" aria-describedby={describedBy}>
      <DialogTitle>{title}</DialogTitle>
      <DialogContent>{children}</DialogContent>
    </Dialog>
  );
}
