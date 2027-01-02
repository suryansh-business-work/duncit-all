import { describe, expect, it } from 'vitest';
import { radii } from '@duncit/auth-tokens';
import { buildTheme } from '../theme';

describe('rounded avatars', () => {
  const avatar = buildTheme('light').components!.MuiAvatar!.styleOverrides!;

  it("take a photo's corners, since they show a logo or a cover", () => {
    expect(avatar.rounded).toEqual({ borderRadius: `${radii.xs}px` });
  });

  it('leave a circular avatar a circle', () => {
    expect(avatar.circular).toBeUndefined();
    expect(avatar.root).not.toHaveProperty('borderRadius');
  });
});
