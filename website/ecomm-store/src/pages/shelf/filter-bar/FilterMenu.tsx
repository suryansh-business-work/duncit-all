import { useId, useState, type ReactNode } from 'react';
import { ButtonBase, Popover } from '@mui/material';
import KeyboardArrowDownRoundedIcon from '@mui/icons-material/KeyboardArrowDownRounded';

import { filterChipSx } from './chipSx';

interface FilterMenuProps {
  label: string;
  /** Drawn dark while this filter narrows the shelf. */
  active: boolean;
  children: ReactNode;
}

/** A chip that opens its filter in a small panel; Escape or a click outside closes it. */
export function FilterMenu({ label, active, children }: Readonly<FilterMenuProps>) {
  const panelId = useId();
  const [anchor, setAnchor] = useState<HTMLElement | null>(null);
  const open = Boolean(anchor);
  return (
    <>
      <ButtonBase aria-haspopup="dialog" aria-expanded={open} aria-controls={open ? panelId : undefined} onClick={(event) => setAnchor(event.currentTarget)} sx={filterChipSx(active)}>
        {label}
        <KeyboardArrowDownRoundedIcon fontSize="small" aria-hidden />
      </ButtonBase>
      <Popover
        id={panelId}
        open={open}
        anchorEl={anchor}
        onClose={() => setAnchor(null)}
        anchorOrigin={{ vertical: 'bottom', horizontal: 'left' }}
        slotProps={{ paper: { variant: 'outlined', role: 'dialog', 'aria-label': label, sx: { mt: '8px', p: '20px', width: 300, maxHeight: 420 } } }}
      >
        {children}
      </Popover>
    </>
  );
}
