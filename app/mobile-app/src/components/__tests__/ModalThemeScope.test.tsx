import { act, screen } from '@testing-library/react-native';
import { Text } from 'react-native';
import { colorThemes, dark } from '@duncit/auth-tokens';

import { ColorThemeLayer } from '@/components/ColorThemeLayer';
import { ModalThemeScope } from '@/components/ModalThemeScope';
import { ModalThemeScope as WebModalThemeScope } from '@/components/ModalThemeScope/ModalThemeScope.web';
import { useThemeColors } from '@/hooks/useThemeColors';
import { useThemeStore } from '@/stores/theme.store';
import { renderWithProviders } from '@/utils/test-utils';

/** Prints the CTA fill the theme inside the scope resolves to. */
function Probe() {
  const { primary } = useThemeColors();
  return <Text testID="primary">{primary}</Text>;
}

beforeEach(() => {
  useThemeStore.setState({ savedMode: null, savedTheme: null, branding: null });
  useThemeStore.getState().syncDevice(null);
});

describe.each([
  ['native', ModalThemeScope],
  ['web', WebModalThemeScope],
])('ModalThemeScope (%s)', (_name, Scope) => {
  // A new element each time: the test renderer does not tell mounted components
  // about a new sub-theme by itself, as the device does.
  const tree = () => (
    <ColorThemeLayer mode="dark">
      <Scope>
        <Probe />
      </Scope>
    </ColorThemeLayer>
  );

  it('keeps the colour theme picked after launch inside a modal', () => {
    const view = renderWithProviders(tree());
    expect(screen.getByTestId('primary').props.children).toBe(dark.primary);

    act(() => useThemeStore.getState().setTheme('duncitRed'));
    view.rerender(tree());

    expect(screen.getByTestId('primary').props.children).toBe(colorThemes.duncitRed.dark.primary);
  });

  it('paints the launch palettes where no colour layer is around it', () => {
    renderWithProviders(
      <Scope>
        <Probe />
      </Scope>,
    );

    expect(screen.getByTestId('primary').props.children).toBe(dark.primary);
  });
});
