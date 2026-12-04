import { getColorThemePref, getThemePref, setColorThemePref, setThemePref } from '@/services/theme';
import { useThemeStore } from '@/stores/theme.store';

jest.mock('@/services/theme');
const mockGet = jest.mocked(getThemePref);
const mockSet = jest.mocked(setThemePref);
const mockGetTheme = jest.mocked(getColorThemePref);
const mockSetTheme = jest.mocked(setColorThemePref);

/** Clear every input, then let the store re-resolve from nothing. */
const reset = () => {
  useThemeStore.setState({ hydrated: false, savedMode: null, savedTheme: null, branding: null });
  useThemeStore.getState().syncDevice(null);
};

beforeEach(() => {
  jest.clearAllMocks();
  mockSet.mockResolvedValue();
  mockSetTheme.mockResolvedValue();
  mockGet.mockResolvedValue(null);
  mockGetTheme.mockResolvedValue(null);
  reset();
});

describe('theme.store', () => {
  it('opens on Violet in dark mode before anything is read', () => {
    expect(useThemeStore.getState()).toMatchObject({
      scheme: 'dark',
      preference: 'dark',
      themeId: 'violet',
    });
    expect(useThemeStore.getState().themeIds[0]).toBe('violet');
    expect(useThemeStore.getState().themeIds).toHaveLength(9);
  });

  it('hydrates the persisted mode and colour theme', async () => {
    mockGet.mockResolvedValue('light');
    mockGetTheme.mockResolvedValue('ocean');
    await useThemeStore.getState().hydrate();
    expect(useThemeStore.getState()).toMatchObject({
      scheme: 'light',
      themeId: 'ocean',
      hydrated: true,
    });
  });

  it('keeps the dark Violet default when nothing is persisted', async () => {
    await useThemeStore.getState().hydrate();
    expect(useThemeStore.getState()).toMatchObject({
      scheme: 'dark',
      themeId: 'violet',
      hydrated: true,
    });
  });

  it('toggles what is on screen into a fixed mode and persists it', () => {
    useThemeStore.getState().toggle();
    expect(useThemeStore.getState().scheme).toBe('light');
    expect(mockSet).toHaveBeenCalledWith('light');
    useThemeStore.getState().toggle();
    expect(useThemeStore.getState().scheme).toBe('dark');
    expect(mockSet).toHaveBeenLastCalledWith('dark');
  });

  it('follows the device on System, and changes with it', () => {
    useThemeStore.getState().setPreference('system');
    useThemeStore.getState().syncDevice('light');
    expect(useThemeStore.getState()).toMatchObject({ preference: 'system', scheme: 'light' });
    useThemeStore.getState().syncDevice('dark');
    expect(useThemeStore.getState().scheme).toBe('dark');
    useThemeStore.getState().syncDevice(undefined);
    expect(useThemeStore.getState().scheme).toBe('light');
  });

  it('switches the colour theme and persists it', () => {
    useThemeStore.getState().setTheme('emerald');
    expect(useThemeStore.getState().themeId).toBe('emerald');
    expect(mockSetTheme).toHaveBeenCalledWith('emerald');
  });

  it("takes Admin → Branding's defaults when nothing is saved, and narrows the offered themes", () => {
    useThemeStore.getState().syncBranding({
      default_color_theme: 'teal',
      default_color_mode: 'LIGHT',
      enabled_color_themes: ['teal', 'ocean'],
    });
    expect(useThemeStore.getState()).toMatchObject({
      themeId: 'teal',
      scheme: 'light',
      themeIds: ['violet', 'teal', 'ocean'],
    });
  });

  it('falls back to the default for a saved theme that is no longer offered', () => {
    useThemeStore.getState().setTheme('berry');
    useThemeStore
      .getState()
      .syncBranding({ default_color_theme: 'teal', enabled_color_themes: ['teal'] });
    expect(useThemeStore.getState().themeId).toBe('teal');
    useThemeStore.getState().syncBranding(undefined);
    expect(useThemeStore.getState().themeId).toBe('berry');
  });

  it('logs, rather than throws, when the choice cannot be saved', async () => {
    mockSet.mockRejectedValueOnce(new Error('keychain locked'));
    mockSetTheme.mockRejectedValueOnce(new Error('keychain locked'));
    useThemeStore.getState().setPreference('light');
    useThemeStore.getState().setTheme('coral');
    await Promise.resolve();
    expect(useThemeStore.getState()).toMatchObject({ scheme: 'light', themeId: 'coral' });
  });
});
