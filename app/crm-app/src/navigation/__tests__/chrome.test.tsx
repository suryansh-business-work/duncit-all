import type { ReactNode } from 'react';
import { render, renderHook, screen } from '@testing-library/react-native';
import { TamaguiProvider, Theme } from 'tamagui';

import config, { crmTheme } from '../../../tamagui.config';
import { AppNavigation } from '../AppNavigation';
import {
  TAB_INDICATOR,
  activeTabInk,
  chromeFor,
  consoleChrome,
  navigationTheme,
  useConsoleChrome,
} from '../chrome';
import { TabIcon } from '../TabIcon';
import { accentOf } from '@/theme/colorThemes';

jest.mock('../RootNavigator', () => {
  const { Text: MockText } = jest.requireActual('react-native');
  return { RootNavigator: () => <MockText>root navigator</MockText> };
});

/** The header, tab bar and navigator colours: the portal's AppBar look, in both modes. */

function inMode(mode: 'light' | 'dark') {
  return function ModeWrapper({ children }: { children: ReactNode }) {
    return (
      <TamaguiProvider config={config} defaultTheme={mode}>
        <Theme name={mode}>{children}</Theme>
      </TamaguiProvider>
    );
  };
}

describe('consoleChrome', () => {
  it.each(['light', 'dark'] as const)(
    'paints the %s app bar Duncit CRM red with white title and icons',
    (mode) => {
      const t = crmTheme(mode);
      const chrome = consoleChrome(mode);
      expect(chrome.stackHeader.headerStyle.backgroundColor).toBe(t.primary);
      expect(chrome.stackHeader.headerTintColor).toBe(t.onPrimary);
      expect(chrome.tabsHeader.headerStyle).toMatchObject({
        backgroundColor: t.primary,
        elevation: 0,
        borderBottomWidth: 0,
      });
      expect(chrome.tabsHeader.headerTitleStyle.color).toBe(t.onPrimary);
    },
  );

  it.each(['light', 'dark'] as const)(
    'marks the current %s tab with a soft red pill behind its icon, the others muted',
    (mode) => {
      const t = crmTheme(mode);
      const { tabBar, tabIndicator } = consoleChrome(mode);
      // The pill is behind the icon only (Material 3), so the item itself is never filled.
      expect(tabIndicator).toBe(t.primarySoft);
      expect(tabBar).not.toHaveProperty('tabBarActiveBackgroundColor');
      expect(tabBar.tabBarIconStyle).toEqual({
        width: TAB_INDICATOR.width,
        height: TAB_INDICATOR.height,
      });
      expect(tabBar.tabBarActiveTintColor).toBe(activeTabInk(mode));
      expect(tabBar.tabBarInactiveTintColor).toBe(t.muted);
      expect(tabBar.tabBarStyle.backgroundColor).toBe(t.surface);
    },
  );

  it('uses the deeper red for the light current tab and the ink on dark (the accent fails on the pill)', () => {
    expect(activeTabInk('light')).toBe(crmTheme('light').primaryHover);
    expect(activeTabInk('dark')).toBe(crmTheme('dark').color);
  });
});

describe('navigationTheme', () => {
  it('gives the navigator the dark page and card colours in dark mode', () => {
    const t = crmTheme('dark');
    const theme = navigationTheme('dark');
    expect(theme.dark).toBe(true);
    expect(theme.colors).toEqual({
      primary: t.accentText,
      background: t.background,
      card: t.surface,
      text: t.color,
      border: t.borderColor,
      notification: t.danger,
    });
    expect(theme.fonts).toBeDefined();
  });

  it('keeps the light page in light mode', () => {
    const theme = navigationTheme('light');
    expect(theme.dark).toBe(false);
    expect(theme.colors.background).toBe(crmTheme('light').background);
  });
});

describe('useConsoleChrome', () => {
  it.each(['light', 'dark'] as const)('follows the %s theme it renders in', (mode) => {
    const { result } = renderHook(() => useConsoleChrome(), { wrapper: inMode(mode) });
    expect(result.current.tabBar.tabBarActiveTintColor).toBe(activeTabInk(mode));
  });

  it('paints the app bar in the colour theme picked in Settings › Appearance', () => {
    function OceanDark({ children }: { children: ReactNode }) {
      return (
        <TamaguiProvider config={config} defaultTheme="dark">
          <Theme name="dark">
            <Theme name="ocean">{children}</Theme>
          </Theme>
        </TamaguiProvider>
      );
    }
    const { result } = renderHook(() => useConsoleChrome(), { wrapper: OceanDark });
    expect(result.current.stackHeader.headerStyle.backgroundColor).toBe(
      accentOf('ocean', 'dark').main,
    );
  });
});

describe('chromeFor', () => {
  it('builds the chrome once per mode and colour theme', () => {
    const first = chromeFor('light_teal');
    expect(chromeFor('light_teal')).toBe(first);
    expect(first.stackHeader.headerStyle.backgroundColor).toBe(accentOf('teal').main);
    expect(chromeFor('dark_teal')).not.toBe(first);
  });

  it('reads a bare mode, or an unknown theme, as the default theme', () => {
    expect(chromeFor('light').stackHeader.headerStyle.backgroundColor).toBe(
      accentOf('violet').main,
    );
    expect(chromeFor('dark_rose')).toBe(chromeFor('dark'));
  });
});

describe('AppNavigation', () => {
  // The container waits for the launch link before it draws the navigator.
  it.each([true, false])(
    'renders the navigator once the launch link is read (dark: %s)',
    async (dark) => {
      render(<AppNavigation dark={dark} />, { wrapper: inMode(dark ? 'dark' : 'light') });
      expect(await screen.findByText('root navigator')).toBeTruthy();
    },
  );

  it('re-renders a colour theme from the navigation theme it already built', async () => {
    const { rerender } = render(<AppNavigation dark themeId="berry" />, {
      wrapper: inMode('dark'),
    });
    expect(await screen.findByText('root navigator')).toBeTruthy();
    rerender(<AppNavigation dark themeId="berry" />);
    expect(await screen.findByText('root navigator')).toBeTruthy();
  });
});

describe('TabIcon', () => {
  it('draws the pill only behind the current tab’s icon', () => {
    const wrapper = inMode('light');
    const { rerender } = render(<TabIcon name="groups" color="#000" focused indicator="#fee" />, {
      wrapper,
    });
    expect(screen.getByTestId('tab-indicator-groups')).toBeOnTheScreen();
    rerender(<TabIcon name="groups" color="#000" focused={false} indicator="#fee" />);
    expect(screen.queryByTestId('tab-indicator-groups')).toBeNull();
  });
});
