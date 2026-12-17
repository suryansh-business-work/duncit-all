import { useId, type ReactNode } from 'react';
import { Dialog, DialogContent, DialogTitle, GlobalStyles } from '@mui/material';

interface Props {
  open: boolean;
  title: string;
  onClose: () => void;
  testId: string;
  /** Printing prints this dialog alone, without its buttons (`data-no-print`). */
  printable?: boolean;
  children: ReactNode;
}

/** While printing: only the printable dialog's paper, nothing of the page under it. */
const PRINT_ONLY_THIS = {
  '@media print': {
    'body > *:not([data-print-root])': { display: 'none !important' },
    '[data-print-root] .MuiBackdrop-root, [data-print-root] [data-no-print]': { display: 'none !important' },
  },
};

/** A counter dialog: named by its title, closed with Escape or a click outside (the form's own Cancel does the same). */
export default function PosDialog({ open, title, onClose, testId, printable = false, children }: Readonly<Props>) {
  const titleId = useId();
  return (
    <Dialog open={open} onClose={onClose} fullWidth maxWidth="xs" aria-labelledby={titleId} data-testid={testId} data-print-root={printable ? '' : undefined}>
      {printable && open ? <GlobalStyles styles={PRINT_ONLY_THIS} /> : null}
      <DialogTitle id={titleId}>{title}</DialogTitle>
      <DialogContent>{children}</DialogContent>
    </Dialog>
  );
}
