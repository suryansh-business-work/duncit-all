import { ButtonBase, Typography } from '@mui/material';
import type { HostPodAction } from '../host-pod-action-list';

interface Props {
  action: HostPodAction;
  podId?: string;
  pick: (action: () => void) => () => void;
}

/** An everyday action as a tile at the top of the sheet. */
export default function ActionTile({ action, podId, pick }: Readonly<Props>) {
  const { key, label, Icon, disabled, run } = action;
  return (
    <ButtonBase
      focusRipple
      disabled={disabled}
      onClick={pick(run)}
      data-testid={`host-pod-action-${key}-${podId}`}
      sx={{
        flexDirection: 'column',
        alignItems: 'flex-start',
        justifyContent: 'space-between',
        textAlign: 'left',
        gap: 1,
        p: 2,
        minHeight: 96,
        borderRadius: 2,
        bgcolor: 'action.hover',
        opacity: disabled ? 0.5 : 1,
        '&:focus-visible': { outline: '2px solid', outlineColor: 'primary.main' },
      }}
    >
      <Icon fontSize="small" color={disabled ? 'disabled' : 'primary'} />
      <Typography variant="body2" sx={{ fontWeight: 600 }}>
        {label}
      </Typography>
    </ButtonBase>
  );
}
