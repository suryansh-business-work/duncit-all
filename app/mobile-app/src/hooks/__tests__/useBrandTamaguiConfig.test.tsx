import { renderHook } from '@testing-library/react-native';
import { updateTheme } from 'tamagui';
import { colorThemes, type ModeColors } from '@duncit/auth-tokens';
import type { ThemePalettes } from '@duncit/utils';

import { useBrandTamaguiConfig } from '@/hooks/useBrandTamaguiConfig';
import config, { LOCAL_PALETTES } from '../../../tamagui.config';

jest.mock('tamagui', () => ({
  ...jest.requireActual('tamagui'),
  updateTheme: jest.fn(),
}));

const mockedUpdate = updateTheme as jest.Mock;
type Props = { font?: string; palettes: ThemePalettes<ModeColors> };
const ocean: ThemePalettes<ModeColors> = {
  light: colorThemes.ocean.light,
  dark: colorThemes.ocean.dark,
};

beforeEach(() => mockedUpdate.mockClear());

describe('useBrandTamaguiConfig', () => {
  it('keeps the bundled config while no font or other palette is in play, and repaints nothing', () => {
    const { result } = renderHook(() => useBrandTamaguiConfig(undefined, LOCAL_PALETTES));
    expect(result.current).toBe(config);
    expect(mockedUpdate).not.toHaveBeenCalled();
  });

  it('builds a config around the palettes it opens with, without a repaint', () => {
    const { result } = renderHook(() => useBrandTamaguiConfig(undefined, ocean));
    expect(result.current).not.toBe(config);
    expect(result.current.themes.dark?.primary?.val).toBe(colorThemes.ocean.dark.primary);
    expect(mockedUpdate).not.toHaveBeenCalled();
  });

  it('repaints the live light and dark themes when a colour theme is picked', () => {
    const { rerender } = renderHook(
      ({ palettes }: Props) => useBrandTamaguiConfig(undefined, palettes),
      {
        initialProps: { palettes: LOCAL_PALETTES },
      },
    );
    rerender({ palettes: ocean });

    expect(mockedUpdate).toHaveBeenCalledTimes(2);
    const [light, dark] = mockedUpdate.mock.calls.map(([arg]) => arg);
    expect(light.name).toBe('light');
    expect(light.theme.primary).toBe(colorThemes.ocean.light.primary);
    // Light cards are borderless; dark ones keep the hairline.
    expect(light.theme.cardBorder).toBe('transparent');
    expect(dark.name).toBe('dark');
    expect(dark.theme.primary).toBe(colorThemes.ocean.dark.primary);
    expect(dark.theme.cardBorder).toBe(colorThemes.ocean.dark.border);
  });

  it('does not repaint again for the same palettes, or for a new font alone', () => {
    const { rerender, result } = renderHook(
      ({ font, palettes }: Props) => useBrandTamaguiConfig(font, palettes),
      { initialProps: { font: undefined, palettes: ocean } as Props },
    );
    rerender({ font: undefined, palettes: ocean });
    rerender({ font: 'Quicksand', palettes: ocean });
    expect(mockedUpdate).not.toHaveBeenCalled();
    expect(result.current.fonts.body.family).toBe('Quicksand');
  });
});
