import { useId, useState, type ReactNode } from 'react';
import { Box, ListItemIcon, ListItemText, ListSubheader, Menu, MenuItem, Stack, Tooltip, Typography, type SxProps, type Theme } from '@mui/material';
import CheckRoundedIcon from '@mui/icons-material/CheckRounded';
import KeyboardArrowUpRoundedIcon from '@mui/icons-material/KeyboardArrowUpRounded';
import { DuncitIconButton } from '@duncit/buttons';
import { DICTATION_MODES, type DictationMode } from '@duncit/utils';
import { mergeSx } from '../mergeSx';

export interface DictationModeLabels {
  /** The arrow's name: opens the options. */
  open: string;
  /** Above the options. */
  title: string;
  /** Under the options when this browser has no live engine. */
  unavailable: string;
  modes: Record<DictationMode, { label: string; hint: string }>;
}

export interface DictationMicButtonProps {
  /** The mic's name: starts listening. */
  micLabel: string;
  micIcon: ReactNode;
  onStart: () => void;
  /** The current choice and how to change it; without them only the mic shows. */
  mode?: DictationMode;
  onModeChange?: (mode: DictationMode) => void;
  liveSupported?: boolean;
  labels: DictationModeLabels;
  /** Looks off and can still be pressed: pressing the mic explains why (AI switched off). */
  off?: boolean;
  disabled?: boolean;
  size?: 'small' | 'medium';
  /** The mic's own size and place in its bar (a 44px touch square on mWeb). */
  micSx?: SxProps<Theme>;
}

/**
 * The mic with its options, as in a video call: one pill holding an up arrow
 * and the mic. The arrow opens the options above it, Live or Live + accuracy
 * check, and the choice is remembered on the device. Native twin: AskMicButton.
 */
export function DictationMicButton(props: Readonly<DictationMicButtonProps>) {
  const { micLabel, micIcon, onStart, mode, onModeChange, liveSupported = true, labels, off = false, disabled = false, size = 'medium', micSx } = props;
  const [anchor, setAnchor] = useState<HTMLElement | null>(null);
  const menuId = useId();
  const choose = (next: DictationMode) => {
    onModeChange?.(next);
    setAnchor(null);
  };

  const mic = (
    <Tooltip title={micLabel}>
      <span>
        <DuncitIconButton
          aria-label={micLabel}
          // Not `disabled` when off: it stays in the tab order, and pressing it explains.
          aria-disabled={off || undefined}
          disabled={disabled}
          size={size}
          onClick={onStart}
          sx={mergeSx(micSx ?? {}, off ? { color: 'action.disabled' } : undefined)}
        >
          {micIcon}
        </DuncitIconButton>
      </span>
    </Tooltip>
  );
  if (!mode || !onModeChange) return mic;

  return (
    <Stack direction="row" data-testid="dictation-mic" sx={{ alignItems: 'center', flexShrink: 0, borderRadius: 5, bgcolor: 'action.hover' }}>
      <Tooltip title={labels.open}>
        <span>
          <DuncitIconButton
            aria-label={labels.open}
            aria-haspopup="menu"
            aria-expanded={anchor ? true : undefined}
            aria-controls={anchor ? menuId : undefined}
            disabled={disabled}
            size="small"
            onClick={(event) => setAnchor(event.currentTarget)}
          >
            <KeyboardArrowUpRoundedIcon fontSize="small" />
          </DuncitIconButton>
        </span>
      </Tooltip>
      {mic}
      <Menu
        id={menuId}
        anchorEl={anchor}
        open={anchor !== null}
        onClose={() => setAnchor(null)}
        anchorOrigin={{ vertical: 'top', horizontal: 'left' }}
        transformOrigin={{ vertical: 'bottom', horizontal: 'left' }}
        slotProps={{ paper: { sx: { maxWidth: (theme) => theme.spacing(40) } } }}
      >
        <ListSubheader disableSticky sx={{ lineHeight: 2.5 }}>
          {labels.title}
        </ListSubheader>
        {DICTATION_MODES.map((choice) => (
          <MenuItem key={choice} role="menuitemradio" aria-checked={mode === choice} selected={mode === choice} onClick={() => choose(choice)} sx={{ alignItems: 'flex-start', whiteSpace: 'normal' }}>
            <ListItemIcon sx={{ pt: 0.5 }}>{mode === choice ? <CheckRoundedIcon fontSize="small" /> : null}</ListItemIcon>
            <ListItemText primary={labels.modes[choice].label} secondary={labels.modes[choice].hint} />
          </MenuItem>
        ))}
        {liveSupported ? null : (
          <Box sx={{ px: 2, pt: 1, pb: 0.5 }}>
            <Typography variant="caption" sx={{ color: 'text.secondary' }}>
              {labels.unavailable}
            </Typography>
          </Box>
        )}
      </Menu>
    </Stack>
  );
}
