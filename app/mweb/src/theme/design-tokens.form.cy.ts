import { describe, expect, it } from 'vitest';
import tokens, {
  brand,
  neutral,
  semantic,
  surface,
  light,
  dark,
  auth,
  colorThemes,
  colorThemeDefaults,
} from '@duncit/auth-tokens';

// Regression guard for the Vite dev crash:
//   "module '/@fs/.../tokens.cjs?import' does not provide an export named 'default'"
// The shared package must import cleanly through Vite's ESM pipeline (same path
// the dev server uses) and expose every named export the apps consume.
describe('@duncit/auth-tokens', () => {
  it('imports through Vite with a default + all named exports', () => {
    expect(tokens).toBeDefined();
    expect(brand[500]).toBe('#ff5757');
    expect(neutral[900]).toBe('#111827');
    expect(semantic.error).toBe('#dc2626');
    expect(surface.paper).toBe('#ffffff');
    expect(light.brand).toBe('#f82c2e');
  });

  it('makes the default colour theme (Violet) the base light and dark palettes', () => {
    // The colour-theme redesign: the palettes every app paints from before a
    // theme is picked are the default theme's own, not a separate red set.
    expect(colorThemeDefaults.theme).toBe('violet');
    const base = colorThemes[colorThemeDefaults.theme];
    expect(light.primary).toBe(base.light.primary);
    expect(dark.primary).toBe(base.dark.primary);
    expect(dark.bg).toBe(base.dark.bg);
  });

  it('exposes the auth/login visual tokens (gradients, accent, avatars, legal)', () => {
    expect(auth.accent).toBe('#ff5757');
    expect(auth.avatars).toHaveLength(3);
    expect(auth.bgGradient.light).toHaveLength(3);
    expect(auth.cardGradient.dark).toHaveLength(3);
    expect(auth.legal.termsUrl).toMatch(/^https:\/\//);
  });
});
