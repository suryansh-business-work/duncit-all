import { describe, expect, it } from 'vitest';
import { createTheme, getContrastRatio } from '@mui/material/styles';
import { primaryHeroBackground } from '../src/primaryHero';

describe('primaryHeroBackground', () => {
  it.each(['light', 'dark'] as const)('paints white text on a readable accent in %s mode', (mode) => {
    // The portal theme lightens `main` in dark mode; the banner must not follow it.
    const theme = createTheme({ palette: { mode, primary: { main: '#ff8a80', dark: '#b71c1c' } } });
    const background = primaryHeroBackground(theme);
    expect(background).toMatch(/^linear-gradient\(135deg, rgb\(.+\) 0%, #b71c1c 100%\)$/);
    const [start = ''] = background.match(/rgb\([^)]+\)/) ?? [];
    expect(getContrastRatio('#ffffff', start)).toBeGreaterThan(4.5);
    expect(background).not.toContain('#ff8a80');
  });
});
