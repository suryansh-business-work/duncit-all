import { useId, type ReactNode } from 'react';
import { Dialog, DialogContent, DialogTitle } from '@mui/material';

interface Props {
  title: string;
  /** True while a save is on its way: the dialog cannot be dismissed then. */
  busy: boolean;
  maxWidth?: 'sm' | 'md';
  onClose: () => void;
  children: ReactNode;
}

/** One form in a dialog. Mount it only while it is open, so the form starts fresh every time. */
export default function FormDialog({ title, busy, maxWidth = 'sm', onClose, children }: Readonly<Props>) {
  const titleId = useId();
  return (
    <Dialog open onClose={busy ? undefined : onClose} fullWidth maxWidth={maxWidth} aria-labelledby={titleId}>
      <DialogTitle id={titleId}>{title}</DialogTitle>
      <DialogContent dividers>{children}</DialogContent>
    </Dialog>
  );
}
