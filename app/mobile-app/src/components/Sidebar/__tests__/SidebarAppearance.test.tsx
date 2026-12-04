import { StyleSheet } from 'react-native';
import { fireEvent, screen } from '@testing-library/react-native';
import { colorThemes } from '@duncit/auth-tokens';

import { SidebarAppearance } from '@/components/Sidebar/SidebarAppearance';
import { useEffectiveScheme, useSchemeLocked } from '@/hooks/useEffectiveScheme';
import { useThemeStore } from '@/stores/theme.store';
import { renderWithProviders } from '@/utils/test-utils';

jest.mock('@/hooks/useEffectiveScheme', () => ({
  useEffectiveScheme: jest.fn(),
  useSchemeLocked: jest.fn(),
}));
jest.mock('@/services/theme', () => ({
  getThemePref: jest.fn().mockResolvedValue(null),
  setThemePref: jest.fn().mockResolvedValue(undefined),
  getColorThemePref: jest.fn().mockResolvedValue(null),
  setColorThemePref: jest.fn().mockResolvedValue(undefined),
}));

const mockScheme = jest.mocked(useEffectiveScheme);
const mockLocked = jest.mocked(useSchemeLocked);

/** The fill a theme's swatch disc is painted with. */
const swatchFill = (id: string) =>
  StyleSheet.flatten(screen.getByTestId(`appearance-theme-${id}-swatch`).props.style)
    .backgroundColor;

beforeEach(() => {
  mockScheme.mockReturnValue('dark');
  mockLocked.mockReturnValue(false);
  useThemeStore.setState({ savedMode: null, savedTheme: null, branding: null });
  useThemeStore.getState().syncDevice(null);
});

describe('SidebarAppearance', () => {
  it('opens on Dark and Violet, naming every mode and theme', () => {
    renderWithProviders(<SidebarAppearance />);
    expect(screen.getByText('Appearance')).toBeOnTheScreen();
    expect(screen.getByTestId('appearance-mode-dark').props['aria-checked']).toBe(true);
    for (const name of ['Light', 'Dark', 'System', 'Violet', 'Duncit Red', 'Berry']) {
      expect(screen.getByText(name)).toBeOnTheScreen();
    }
    expect(screen.getByTestId('appearance-theme-violet').props['aria-checked']).toBe(true);
    expect(swatchFill('violet')).toBe(colorThemes.violet.dark.primary);
  });

  it('paints each swatch in the mode on screen', () => {
    mockScheme.mockReturnValue('light');
    renderWithProviders(<SidebarAppearance />);
    expect(swatchFill('ocean')).toBe(colorThemes.ocean.light.primary);
  });

  it('saves a new mode and theme through the store', () => {
    renderWithProviders(<SidebarAppearance />);
    fireEvent.press(screen.getByTestId('appearance-mode-light'));
    expect(useThemeStore.getState().preference).toBe('light');
    fireEvent.press(screen.getByTestId('appearance-theme-teal'));
    expect(useThemeStore.getState().themeId).toBe('teal');
    fireEvent.press(screen.getByTestId('appearance-theme-reset'));
    expect(useThemeStore.getState().themeId).toBe('violet');
  });

  it('greys the mode out and says why while a festive look pins it', () => {
    mockLocked.mockReturnValue(true);
    renderWithProviders(<SidebarAppearance />);
    expect(screen.getByText('A festive look sets the mode right now.')).toBeOnTheScreen();
    expect(screen.getByTestId('appearance-mode-light').props['aria-disabled']).toBe(true);
    fireEvent.press(screen.getByTestId('appearance-mode-light'));
    expect(useThemeStore.getState().preference).toBe('dark');
  });

  it('offers only the themes the admin allows', () => {
    useThemeStore.getState().syncBranding({ enabled_color_themes: ['ocean'] });
    renderWithProviders(<SidebarAppearance />);
    expect(screen.getByTestId('appearance-theme-ocean')).toBeOnTheScreen();
    expect(screen.queryByTestId('appearance-theme-berry')).toBeNull();
  });
});
