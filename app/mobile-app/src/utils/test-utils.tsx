import { render } from '@testing-library/react-native';
import type { ReactElement, ReactNode } from 'react';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { TamaguiProvider } from 'tamagui';

import config from '../../tamagui.config';

/** The providers the app relies on; the wrapper for `renderHook`. */
export function TestProviders({ children }: Readonly<{ children: ReactNode }>) {
  return (
    <TamaguiProvider config={config} defaultTheme="light">
      <SafeAreaProvider
        initialMetrics={{
          frame: { x: 0, y: 0, width: 390, height: 844 },
          insets: { top: 47, left: 0, right: 0, bottom: 34 },
        }}
      >
        {children}
      </SafeAreaProvider>
    </TamaguiProvider>
  );
}

/** Renders a component tree with the providers the app relies on. */
export function renderWithProviders(ui: ReactElement) {
  return render(ui, { wrapper: TestProviders });
}
