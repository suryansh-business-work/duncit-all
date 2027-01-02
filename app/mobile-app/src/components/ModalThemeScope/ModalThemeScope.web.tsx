import { useContext, type ReactNode } from 'react';
import { Theme } from 'tamagui';
import { typography } from '@duncit/auth-tokens';

import { ColorSubThemeContext } from '@/components/ColorThemeLayer';
import { useEffectiveScheme } from '@/hooks/useEffectiveScheme';

/**
 * A React Native `<Modal>` portals its content to `document.body` on
 * react-native-web — outside the Tamagui provider — so the drawer/overlay loses
 * the theme's CSS variables and the inherited Quicksand font, falling back to
 * the browser defaults. Re-apply both here. `display: contents` keeps the
 * modal's own (absolutely positioned) layout untouched.
 */
export function ModalThemeScope({ children }: Readonly<{ children: ReactNode }>) {
  const scheme = useEffectiveScheme();
  const colourTheme = useContext(ColorSubThemeContext);
  return (
    <Theme name={scheme}>
      <Theme name={colourTheme}>
        <div style={{ display: 'contents', fontFamily: typography.fontFamily }}>{children}</div>
      </Theme>
    </Theme>
  );
}
