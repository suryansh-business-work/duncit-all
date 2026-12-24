import type { ReactNode } from 'react';
import { ListItemButton, ListItemIcon, ListItemText, Switch } from '@mui/material';
import ChevronRightIcon from '@mui/icons-material/ChevronRight';

interface Props {
  icon: ReactNode;
  label: string;
  /** The current setting, shown under the label. */
  value?: string;
  onClick: () => void;
  /** For an on / off row: its state (the row is then a switch). */
  checked?: boolean;
}

/** One line of the settings menu: an icon, its name, what it is set to, and a chevron or a switch. */
export default function SettingsRow({ icon, label, value, onClick, checked }: Readonly<Props>) {
  const isSwitch = checked !== undefined;
  return (
    // A real <button>: MUI no longer gives a div the button role, and a row people tab to and press needs one.
    <ListItemButton component="button" onClick={onClick} role={isSwitch ? 'switch' : undefined} aria-checked={isSwitch ? checked : undefined}>
      <ListItemIcon sx={{ minWidth: (theme) => theme.spacing(5) }}>{icon}</ListItemIcon>
      <ListItemText primary={label} secondary={value} />
      {isSwitch ? <Switch edge="end" checked={checked} tabIndex={-1} slotProps={{ input: { 'aria-hidden': true } }} /> : <ChevronRightIcon fontSize="small" />}
    </ListItemButton>
  );
}
