import { useContext, type ReactNode } from 'react';
import { Theme } from 'tamagui';

import { ColorSubThemeContext } from '@/components/ColorThemeLayer';
import { useEffectiveScheme } from '@/hooks/useEffectiveScheme';

/**
 * Re-applies the active Tamagui mode and colour theme inside a React Native `<Modal>`. On native
 * this is the theme only; the web counterpart (`ModalThemeScope.web.tsx`) also
 * restores the brand font, because react-native-web portals modal content to
 * `document.body` — outside the provider — where theme tokens and the inherited
 * font would otherwise fall back to browser defaults.
 */
export function ModalThemeScope({ children }: Readonly<{ children: ReactNode }>) {
  const scheme = useEffectiveScheme();
  // The mode alone would drop the colour theme picked in Sidebar → Appearance.
  const colourTheme = useContext(ColorSubThemeContext);
  return (
    <Theme name={scheme}>
      <Theme name={colourTheme}>{children}</Theme>
    </Theme>
  );
}
