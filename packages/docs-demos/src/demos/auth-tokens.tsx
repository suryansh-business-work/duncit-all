import { auth, brand, colorThemeDefaults, colorThemes, dark, light, neutral, radii, semantic, typography } from '@duncit/auth-tokens';
import { defineDemo, defineDemos } from '../types';

interface SwatchMock {
  /** Which mode's palette to read: the app renders one of these two. */
  mode: 'light' | 'dark';
}

/** A colour, shown as a colour rather than as a hex string in a table. */
function Swatch({ name, value }: Readonly<{ name: string; value: string }>) {
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 190 }}>
      <span
        style={{
          width: 26,
          height: 26,
          borderRadius: 6,
          background: value,
          border: '1px solid rgba(128,128,128,0.35)',
          flexShrink: 0,
        }}
      />
      <span style={{ fontFamily: 'monospace', fontSize: 12 }}>
        {name} <span style={{ opacity: 0.65 }}>{value}</span>
      </span>
    </div>
  );
}

export default defineDemos('auth-tokens', [
  defineDemo<SwatchMock>({
    id: 'palette',
    title: 'The raw design tokens, before any framework touches them',
    note:
      "Switch mode to 'dark'. These base palettes ARE the default colour theme (Violet): `primary` fills every call to action under white text, `accent` is the theme colour as text (lifted in dark mode so it reads on the dark ground) and `brand` stays the Duncit red for the logo. Plain values with no MUI and no Tamagui in sight — which is why mWeb and the native app can both be built from them.",
    mock: { mode: 'light' },
    render: (mock) => {
      const mode = mock.mode === 'dark' ? dark : light;
      return (
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 12 }}>
          {Object.entries(mode).map(([name, value]) => (
            <Swatch key={name} name={name} value={String(value)} />
          ))}
        </div>
      );
    },
    compute: (mock) => ({
      'Brand scale': brand,
      'Neutral scale': neutral,
      'Semantic colours': semantic,
      'Mode read': mock.mode,
      // The fade from the admin's login hero into the page. It flips with the
      // mode so the heading over it keeps its own theme's contrast.
      'Login hero': { ...auth.hero, fade: mock.mode === 'dark' ? auth.hero.dark : auth.hero.light },
      // The login landing fitted to the window (fitScale in @duncit/utils);
      // the heading on the photo sits on auth.hero.scrim in the dark palette.
      'Login fit': auth.fit,
      'Radii': radii,
      'Typography': typography,
    }),
  }),
  defineDemo<SwatchMock>({
    id: 'color-themes',
    title: 'The colour themes of Sidebar → Appearance',
    note:
      "Nine themes, Violet first and the default (dark). Each is a full palette in both modes, so a theme swaps in without a missing colour; `scripts/verify-contrast.mjs` gates every one of them against WCAG 2.2 AA in CI. Each also carries an `accent` for the console-styled CRM app and portal. Switch mode to see the dark fills.",
    mock: { mode: 'dark' },
    render: (mock) => (
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 16 }}>
        {Object.entries(colorThemes).map(([id, theme]) => {
          const p = theme[mock.mode];
          return (
            <div key={id} style={{ background: p.bg, color: p.ink, padding: 12, borderRadius: 16, minWidth: 150 }}>
              <div style={{ fontWeight: 700, marginBottom: 8 }}>{id}</div>
              <div style={{ background: p.surface, padding: 8, borderRadius: 10, marginBottom: 8, color: p.muted }}>surface · muted</div>
              <div style={{ background: p.primary, color: p.onPrimary, padding: '6px 12px', borderRadius: 999, display: 'inline-block' }}>
                Book now
              </div>
              <div style={{ color: p.accent, marginTop: 8, fontWeight: 600 }}>See all</div>
            </div>
          );
        })}
      </div>
    ),
    compute: () => ({ Defaults: colorThemeDefaults, Themes: Object.keys(colorThemes) }),
  }),
]);
