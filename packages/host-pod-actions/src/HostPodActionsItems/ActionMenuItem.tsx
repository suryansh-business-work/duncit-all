import { ListItemIcon, ListItemText, MenuItem } from '@mui/material';
import type { HostPodAction } from '../host-pod-action-list';

interface Props {
  action: HostPodAction;
  podId?: string;
  pick: (action: () => void) => () => void;
}

/** One action as a menu line, in the overflow menu and in the sheet alike. */
export default function ActionMenuItem({ action, podId, pick }: Readonly<Props>) {
  const { key, label, note, Icon, color, disabled, danger, run } = action;
  return (
    <MenuItem
      disabled={disabled}
      onClick={pick(run)}
      sx={{ color: danger ? 'error.main' : undefined, whiteSpace: 'normal' }}
      data-testid={`host-pod-action-${key}-${podId}`}
    >
      <ListItemIcon>
        <Icon fontSize="small" color={color} />
      </ListItemIcon>
      <ListItemText primary={label} secondary={note} />
    </MenuItem>
  );
}
