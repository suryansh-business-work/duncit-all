import { useEffect } from 'react';
import { act, screen } from '@testing-library/react-native';
import { Text } from 'react-native';
import { colorThemes, dark, light } from '@duncit/auth-tokens';

import { ColorThemeLayer } from '@/components/ColorThemeLayer';
import { useThemeColors } from '@/hooks/useThemeColors';
import { useThemeStore } from '@/stores/theme.store';
import { renderWithProviders } from '@/utils/test-utils';

/** Prints the CTA fill the theme on screen resolves to. */
function Probe() {
  const { primary } = useThemeColors();
  return <Text testID="primary">{primary}</Text>;
}

/** Counts how often it is mounted and unmounted. */
let mounts = 0;
let unmounts = 0;
function Lifecycle() {
  useEffect(() => {
    mounts += 1;
    return () => {
      unmounts += 1;
    };
  }, []);
  return null;
}

const tree = (mode: 'light' | 'dark', festive?: boolean) => (
  <ColorThemeLayer mode={mode} festive={festive}>
    <Probe />
    <Lifecycle />
  </ColorThemeLayer>
);

/**
 * On a device Tamagui tells every mounted component about the new sub-theme;
 * the test renderer does not, so each step re-renders the same tree (no
 * remount) and reads what the layer now paints.
 */
function setup(mode: 'light' | 'dark') {
  const view = renderWithProviders(tree(mode));
  const shown = () => screen.getByTestId('primary').props.children;
  const pick = (id: string, nextMode = mode) => {
    act(() => useThemeStore.getState().setTheme(id));
    view.rerender(tree(nextMode));
  };
  return { shown, pick };
}

beforeEach(() => {
  mounts = 0;
  unmounts = 0;
  useThemeStore.setState({ savedMode: null, savedTheme: null, branding: null });
  useThemeStore.getState().syncDevice(null);
});

describe('ColorThemeLayer', () => {
  it('paints the launch palettes (the base sub-theme) for the theme the app opened with', () => {
    const { shown } = setup('dark');
    // The bundled config's launch palettes are the default theme's.
    expect(shown()).toBe(dark.primary);
  });

  it('paints a colour theme picked after launch, in the mode on screen', () => {
    const { shown, pick } = setup('dark');
    pick('ocean');
    expect(shown()).toBe(colorThemes.ocean.dark.primary);
    pick('ocean', 'light');
    expect(shown()).toBe(colorThemes.ocean.light.primary);
  });

  it('goes back to the launch palettes when the launch theme is picked again', () => {
    const { shown, pick } = setup('light');
    pick('berry');
    expect(shown()).toBe(colorThemes.berry.light.primary);
    pick('violet');
    expect(shown()).toBe(light.primary);
  });

  it('switches theme without remounting what is inside it', () => {
    const { pick } = setup('dark');
    pick('emerald');
    pick('teal');
    pick('violet');
    expect(mounts).toBe(1);
    expect(unmounts).toBe(0);
  });

  // The bug this guards: `base` is built before the saved theme is read back,
  // so an app reopened on Duncit Red stayed violet.
  it('paints the saved theme the app opened with, not the config’s base', () => {
    useThemeStore.getState().setTheme('duncitRed');
    const { shown } = setup('dark');
    expect(shown()).toBe(colorThemes.duncitRed.dark.primary);
  });

  it('keeps the launch palettes for the launch theme while a festive look paints', () => {
    useThemeStore.getState().setTheme('duncitRed');
    renderWithProviders(tree('dark', true));
    // The bundled config's `base` stands in for the look's palettes here.
    expect(screen.getByTestId('primary').props.children).toBe(dark.primary);
  });
});
