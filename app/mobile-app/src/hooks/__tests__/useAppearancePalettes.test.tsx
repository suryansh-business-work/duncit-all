import { act, renderHook } from '@testing-library/react-native';
import * as ReactNative from 'react-native';
import { colorThemes, dark, light } from '@duncit/auth-tokens';

import { useAppearancePalettes } from '@/hooks/useAppearancePalettes';
import { useThemeStore } from '@/stores/theme.store';

jest.mock('@/services/theme', () => ({
  getThemePref: jest.fn().mockResolvedValue(null),
  setThemePref: jest.fn().mockResolvedValue(undefined),
  getColorThemePref: jest.fn().mockResolvedValue(null),
  setColorThemePref: jest.fn().mockResolvedValue(undefined),
}));

const local = { light, dark };
const colorScheme = jest.spyOn(ReactNative, 'useColorScheme');

beforeEach(() => {
  colorScheme.mockReturnValue('light');
  useThemeStore.setState({ savedMode: null, savedTheme: null, branding: null });
  useThemeStore.getState().syncDevice(null);
});

describe('useAppearancePalettes', () => {
  it('keeps the bundled palettes object itself for the default theme', () => {
    const { result } = renderHook(() => useAppearancePalettes(local, null));
    expect(result.current).toBe(local);
  });

  it("paints the chosen theme's palettes once one is picked", () => {
    const { result } = renderHook(() => useAppearancePalettes(local, null));
    act(() => useThemeStore.getState().setTheme('ocean'));
    expect(result.current.light).toEqual(colorThemes.ocean.light);
    expect(result.current.dark).toEqual(colorThemes.ocean.dark);
  });

  it("lays Branding's Server tokens over the chosen theme", () => {
    useThemeStore.getState().setTheme('emerald');
    const branding = {
      theme_token_source: 'SERVER',
      theme_tokens_light: { primary: '#123456' },
      theme_tokens_dark: {},
    };
    const { result } = renderHook(() => useAppearancePalettes(local, branding));
    expect(result.current.light.primary).toBe('#123456');
    expect(result.current.light.bg).toBe(colorThemes.emerald.light.bg);
    expect(result.current.dark).toEqual(colorThemes.emerald.dark);
  });

  it("hands the store the device's scheme and Branding's defaults", () => {
    useThemeStore.getState().setPreference('system');
    colorScheme.mockReturnValue('dark');
    renderHook(() => useAppearancePalettes(local, { default_color_theme: 'berry' }));
    expect(useThemeStore.getState()).toMatchObject({ device: 'dark', scheme: 'dark' });
  });

  it("follows Branding's default theme when nothing is saved", () => {
    const { result } = renderHook(() =>
      useAppearancePalettes(local, { default_color_theme: 'teal' }),
    );
    expect(useThemeStore.getState().themeId).toBe('teal');
    expect(result.current.dark).toEqual(colorThemes.teal.dark);
  });
});
