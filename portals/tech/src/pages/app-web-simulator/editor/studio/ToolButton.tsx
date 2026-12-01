import type { ReactNode } from 'react';
import { Tooltip } from '@mui/material';
import { DuncitIconButton } from '@duncit/buttons';

interface Props {
  label: string;
  disabled?: boolean;
  onClick: () => void;
  children: ReactNode;
}

/** One icon of a toolbar, named and explained. The span keeps the explanation while the button is disabled. */
export default function ToolButton({ label, disabled = false, onClick, children }: Readonly<Props>) {
  return (
    <Tooltip title={label}>
      <span>
        <DuncitIconButton size="small" aria-label={label} disabled={disabled} onClick={onClick}>
          {children}
        </DuncitIconButton>
      </span>
    </Tooltip>
  );
}
