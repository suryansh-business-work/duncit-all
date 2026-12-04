import type { ReactNode } from 'react';
import { StyleSheet } from 'react-native';
import { render, screen } from '@testing-library/react-native';
import { TamaguiProvider, Theme } from 'tamagui';

import config from '../../../../tamagui.config';
import { AppearanceCard } from '../AppearanceCard';
import { useAppearanceStore } from '@/stores/appearance.store';
import { accentOf } from '@/theme/colorThemes';

function InMode({ mode, children }: { mode: 'light' | 'dark'; children: ReactNode }) {
  return (
    <TamaguiProvider config={config} defaultTheme={mode}>
      <Theme name={mode}>{children}</Theme>
    </TamaguiProvider>
  );
}

const fill = (id: string) =>
  StyleSheet.flatten(screen.getByTestId(`appearance-theme-${id}-swatch`).props.style)
    .backgroundColor;

beforeEach(() => useAppearanceStore.setState({ mode: null, colorTheme: null }));

describe('AppearanceCard swatches', () => {
  it("show each theme's fill as dark mode paints it", () => {
    render(
      <InMode mode="dark">
        <AppearanceCard />
      </InMode>,
    );
    expect(fill('violet')).toBe(accentOf('violet', 'dark').main);
    expect(fill('ocean')).toBe(accentOf('ocean', 'dark').main);
  });

  it("show each theme's fill as light mode paints it", () => {
    render(
      <InMode mode="light">
        <AppearanceCard />
      </InMode>,
    );
    expect(fill('ocean')).toBe(accentOf('ocean').main);
  });
});
