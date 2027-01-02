import { describe, expect, it } from 'vitest';
import { motion } from '@duncit/auth-tokens';
import { buildTheme } from '../theme';

describe('tappable cards', () => {
  const root = buildTheme('light').components!.MuiCard!.styleOverrides!.root as Record<string, Record<string, string>>;

  it('give under the finger by the design press scale, moving transform only', () => {
    expect(root['&:has(> .MuiCardActionArea-root:active)']).toEqual({ transform: `scale(${motion.pressScale})` });
    expect(root['&:has(> .MuiCardActionArea-root)'].transition).toContain(`transform ${motion.press}ms`);
  });
});
