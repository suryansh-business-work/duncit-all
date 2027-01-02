import { describe, expect, it } from 'vitest';
import { alpha, createTheme } from '@mui/material/styles';
import { dock, spacing } from '@duncit/auth-tokens';

import { FLOATING_BAR_BASE, FLOATING_BAR_BOTTOM, VENUE_TOAST_ROOM_VAR, floatingSurfaceSx } from '../src/floatingBar';

describe('floatingSurfaceSx', () => {
  it.each([
    ['dark', 0.45],
    ['light', 0.12],
  ] as const)('is the bottom menu surface on a %s ground', (mode, shadow) => {
    const theme = createTheme({ palette: { mode } });
    expect(floatingSurfaceSx(theme)).toEqual({
      borderRadius: `${dock.radius}px`,
      border: `1px solid ${theme.palette.divider}`,
      bgcolor: alpha(theme.palette.background.paper, dock.surfaceAlpha),
      backdropFilter: `blur(${dock.blur}px)`,
      boxShadow: `0 12px 32px ${alpha(theme.palette.common.black, shadow)}`,
    });
  });
});

describe('FLOATING_BAR_BOTTOM', () => {
  const base = `max(calc(var(--duncit-bottom-nav-height, 0px) + ${spacing.sm}px), calc(${dock.gap}px + env(safe-area-inset-bottom, 0px)))`;

  it('stands above the published menu height, else the menu gap above the safe area', () => {
    expect(FLOATING_BAR_BASE).toBe(base);
  });

  it('rises by the room the venue requests card publishes', () => {
    expect(VENUE_TOAST_ROOM_VAR).toBe('--duncit-venue-toast-room');
    expect(FLOATING_BAR_BOTTOM).toBe(`calc(${base} + var(--duncit-venue-toast-room, 0px))`);
  });
});
