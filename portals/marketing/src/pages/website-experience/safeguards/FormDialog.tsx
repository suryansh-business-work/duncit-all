import { useId, type ReactNode } from 'react';
import { Dialog, DialogContent, DialogTitle } from '@mui/material';

interface Props {
  title: string;
  onClose: () => void;
  children: ReactNode;
}

/** A dialog around one of this folder's forms, which bring their own buttons. */
export default function FormDialog({ title, onClose, children }: Readonly<Props>) {
  const titleId = useId();
  return (
    <Dialog open onClose={onClose} fullWidth maxWidth="sm" aria-labelledby={titleId}>
      <DialogTitle id={titleId}>{title}</DialogTitle>
      <DialogContent>{children}</DialogContent>
    </Dialog>
  );
}
