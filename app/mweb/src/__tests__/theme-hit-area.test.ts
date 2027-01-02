import { describe, expect, it } from 'vitest';
import { layout } from '@duncit/auth-tokens';
import { buildTheme } from '../theme';

const AREA = {
  position: 'absolute',
  minWidth: layout.touchTargetIos,
  minHeight: layout.touchTargetIos,
  transform: 'translate(-50%, -50%)',
};

describe('touch targets', () => {
  const components = buildTheme('light').components!;
  const chipStyles = components.MuiChip!.styleOverrides as Record<string, unknown>;

  it('gives small buttons and icon buttons a 44px touch area without resizing them', () => {
    for (const name of ['MuiButton', 'MuiIconButton'] as const) {
      const root = components[name]!.styleOverrides!.root as Record<string, unknown>;
      expect(root['&::after']).toMatchObject(AREA);
    }
  });

  it('does the same for chips that can be tapped', () => {
    expect((chipStyles.clickable as Record<string, unknown>)['&::after']).toMatchObject(AREA);
  });

  it('does the same for a link that acts as a button, not for a link inside a sentence', () => {
    const overrides = components.MuiLink!.styleOverrides as Record<string, unknown>;
    expect((overrides.button as Record<string, unknown>)['&::after']).toMatchObject(AREA);
    expect(overrides.root).toBeUndefined();
  });

  it('lets a full-width button label wrap instead of spilling off a narrow screen', () => {
    const overrides = components.MuiButton!.styleOverrides as Record<string, unknown>;
    expect(overrides.fullWidth).toEqual({ whiteSpace: 'normal', textAlign: 'center' });
    expect((overrides.root as Record<string, unknown>).whiteSpace).toBe('nowrap');
  });
});
