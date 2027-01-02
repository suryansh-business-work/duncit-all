import type { ReactNode } from 'react';
import ResponsiveDialog from '../../components/ResponsiveDialog';

interface Props {
  id: string;
  open: boolean;
  title: string;
  onClose: () => void;
  children: ReactNode;
}

/** A checkout's sheet. Its content stays mounted while shut, so form fields
 * keep their state and a refused Pay can focus one as the sheet opens. */
export default function CheckoutSheet({ id, open, title, onClose, children }: Readonly<Props>) {
  return (
    <ResponsiveDialog keepMounted testId={`checkout-sheet-${id}`} maxWidth="xs" open={open} title={title} onClose={onClose}>
      {children}
    </ResponsiveDialog>
  );
}
