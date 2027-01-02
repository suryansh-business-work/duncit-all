import type { ReactNode } from 'react';
import DialogActions from '@mui/material/DialogActions';
import { DuncitButton } from '@duncit/buttons';

interface Props {
  /** The member look (mWeb): the claim on top across the width, Cancel under it. */
  stacked: boolean;
  dismissLabel: string;
  dismissTestId: string;
  onDismiss: () => void;
  /** The claim button. */
  children: ReactNode;
}

const STACKED_SX = { flexDirection: 'column', alignItems: 'stretch', gap: 1, px: 3, pb: 2 } as const;

/** A claim dialog's two answers. Native twin: the claim sheets' footers. */
export function ClaimActions({ stacked, dismissLabel, dismissTestId, onDismiss, children }: Readonly<Props>) {
  if (stacked) {
    return (
      <DialogActions disableSpacing sx={STACKED_SX}>
        {children}
        <DuncitButton variant="outlined" color="inherit" onClick={onDismiss} data-testid={dismissTestId}>
          {dismissLabel}
        </DuncitButton>
      </DialogActions>
    );
  }
  return (
    <DialogActions>
      <DuncitButton onClick={onDismiss} data-testid={dismissTestId}>
        {dismissLabel}
      </DuncitButton>
      {children}
    </DialogActions>
  );
}
