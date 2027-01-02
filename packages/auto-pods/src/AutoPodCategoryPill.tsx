import { useState } from 'react';
import KeyboardArrowDownRoundedIcon from '@mui/icons-material/KeyboardArrowDownRounded';
import CircularProgress from '@mui/material/CircularProgress';
import Menu from '@mui/material/Menu';
import MenuItem from '@mui/material/MenuItem';
import Typography from '@mui/material/Typography';
import { DuncitButton } from '@duncit/buttons';
import { AUTO_POD_PILL_SX } from './pill-style';

export interface AutoPodCategoryOption {
  id: string;
  label: string;
}

export interface AutoPodCategoryPillProps {
  /** The chosen option's id ('' is "all"). */
  value: string;
  /** Every choice, "all" first. */
  options: readonly AutoPodCategoryOption[];
  onChange: (subCategoryId: string) => void;
  /** What the control filters by — the menu's and the button's accessible name. */
  label: string;
  busy: boolean;
  /** Why there is nothing to pick; locks the pill and prints under it. */
  emptyNote?: string;
}

/** The host queue's category filter as a pill that opens its choices in a menu. */
export function AutoPodCategoryPill({
  value,
  options,
  onChange,
  label,
  busy,
  emptyNote,
}: Readonly<AutoPodCategoryPillProps>) {
  const [anchor, setAnchor] = useState<HTMLElement | null>(null);
  const picked = options.find((option) => option.id === value)?.label ?? options[0].label;
  const close = () => setAnchor(null);

  return (
    <>
      <DuncitButton
        color="inherit"
        sx={AUTO_POD_PILL_SX}
        endIcon={
          busy ? (
            <CircularProgress size={16} data-testid="auto-pod-select-loading" />
          ) : (
            <KeyboardArrowDownRoundedIcon />
          )
        }
        disabled={busy || !!emptyNote}
        aria-haspopup="menu"
        aria-expanded={anchor !== null}
        aria-label={`${label}: ${picked}`}
        onClick={(event) => setAnchor(event.currentTarget)}
        data-testid="auto-pod-category-filter"
      >
        <Typography component="span" noWrap sx={{ font: 'inherit' }}>
          {picked}
        </Typography>
      </DuncitButton>
      <Menu anchorEl={anchor} open={anchor !== null} onClose={close}>
        {options.map((option) => (
          <MenuItem
            key={option.id}
            selected={option.id === value}
            data-testid={`auto-pod-category-option-${option.id || 'all'}`}
            onClick={() => {
              close();
              onChange(option.id);
            }}
          >
            {option.label}
          </MenuItem>
        ))}
      </Menu>
      {emptyNote ? (
        <Typography variant="body2" color="text.secondary" sx={{ width: '100%' }}>
          {emptyNote}
        </Typography>
      ) : null}
    </>
  );
}
