import { alpha, type Theme } from '@mui/material/styles';
import { dock, spacing } from '@duncit/auth-tokens';

/** How dark the shadow under the bar is, on a dark and on a light ground. */
const SHADOW_DARK = 0.45;
const SHADOW_LIGHT = 0.12;

/** The bottom menu's floating, rounded surface, which every bottom action bar shares. */
export const floatingSurfaceSx = (theme: Theme) => ({
  borderRadius: `${dock.radius}px`,
  border: `1px solid ${theme.palette.divider}`,
  bgcolor: alpha(theme.palette.background.paper, dock.surfaceAlpha),
  backdropFilter: `blur(${dock.blur}px)`,
  boxShadow: `0 12px 32px ${alpha(theme.palette.common.black, theme.palette.mode === 'dark' ? SHADOW_DARK : SHADOW_LIGHT)}`,
});

/** What the venue's waiting-requests card publishes while it is up: the room it takes. */
export const VENUE_TOAST_ROOM_VAR = '--duncit-venue-toast-room';

/** Just above the bottom menu (which publishes its own height), else the menu's gap above the screen's edge. */
export const FLOATING_BAR_BASE = `max(calc(var(--duncit-bottom-nav-height, 0px) + ${spacing.sm}px), calc(${dock.gap}px + env(safe-area-inset-bottom, 0px)))`;

/** Where a floating bar stands: at the base, raised over the venue's waiting-requests card while it is up. */
export const FLOATING_BAR_BOTTOM = `calc(${FLOATING_BAR_BASE} + var(${VENUE_TOAST_ROOM_VAR}, 0px))`;
