import { renderHook } from '@testing-library/react-native';
import { colorThemes, type ModeColors } from '@duncit/auth-tokens';
import type { ThemePalettes, ThemeTokenSettings } from '@duncit/utils';

import { useBrandTamaguiConfig } from '@/hooks/useBrandTamaguiConfig';
import config, { LOCAL_PALETTES } from '../../../tamagui.config';

type Settings = ThemeTokenSettings<ModeColors>;
type Props = { font?: string; palettes: ThemePalettes<ModeColors>; tokens?: Settings | null };
const ocean: ThemePalettes<ModeColors> = {
  light: colorThemes.ocean.light,
  dark: colorThemes.ocean.dark,
};
const serverTokens: Settings = {
  theme_token_source: 'SERVER',
  theme_tokens_light: { primary: '#123456' },
  theme_tokens_dark: { primary: '#654321' },
};

describe('useBrandTamaguiConfig', () => {
  it('keeps the bundled config while no font, other palette or Server tokens are in play', () => {
    const { result } = renderHook(() =>
      useBrandTamaguiConfig(undefined, LOCAL_PALETTES, { theme_token_source: 'LOCAL' }),
    );
    expect(result.current).toBe(config);
  });

  it('builds a config around the palettes it opens with, painted as the base sub-theme', () => {
    const { result } = renderHook(() => useBrandTamaguiConfig(undefined, ocean));
    expect(result.current).not.toBe(config);
    expect(result.current.themes.dark?.primary?.val).toBe(colorThemes.ocean.dark.primary);
    expect(result.current.themes.dark_base?.primary?.val).toBe(colorThemes.ocean.dark.primary);
  });

  it("lays the admin's Server tokens over every colour theme's sub-theme", () => {
    const { result } = renderHook(() =>
      useBrandTamaguiConfig(undefined, LOCAL_PALETTES, serverTokens),
    );
    expect(result.current).not.toBe(config);
    expect(result.current.themes.light_emerald?.primary?.val).toBe('#123456');
    expect(result.current.themes.dark_berry?.primary?.val).toBe('#654321');
    // A key the admin left blank keeps the theme's own value.
    expect(result.current.themes.dark_berry?.accent?.val).toBe(colorThemes.berry.dark.accent);
  });

  it('keeps the same config for the same inputs, and rebuilds for a new font', () => {
    const { rerender, result } = renderHook(
      ({ font, palettes, tokens }: Props) => useBrandTamaguiConfig(font, palettes, tokens),
      { initialProps: { font: undefined, palettes: ocean } as Props },
    );
    const first = result.current;
    rerender({ font: undefined, palettes: ocean });
    expect(result.current).toBe(first);
    rerender({ font: 'Quicksand', palettes: ocean });
    expect(result.current).not.toBe(first);
    expect(result.current.fonts.body.family).toBe('Quicksand');
  });
});
