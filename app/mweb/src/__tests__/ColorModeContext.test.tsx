import '@testing-library/jest-dom/vitest';
import { MockedProvider } from '@apollo/client/testing/react';
import { useTheme } from '@mui/material';
import { fireEvent, render, screen, act } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { colorThemes } from '@duncit/auth-tokens';
import { ColorModeProvider, useColorMode } from '../ColorModeContext';
import { OCCASION_LIVE } from '../hooks/useOccasionLive';
import { COLOR_THEME_BRANDING, COLOR_THEME_KEY } from '../hooks/useColorThemeChoice';

const STORAGE_KEY = 'mweb_color_mode';

/** A matchMedia whose device scheme the test can flip, with the listener captured. */
function mockDevice(dark: boolean) {
  let listener: ((event: MediaQueryListEvent) => void) | null = null;
  vi.spyOn(globalThis, 'matchMedia').mockReturnValue({
    matches: dark,
    addEventListener: (_: string, fn: (event: MediaQueryListEvent) => void) => {
      listener = fn;
    },
    removeEventListener: vi.fn(),
  } as unknown as MediaQueryList);
  return (next: boolean) => act(() => listener?.({ matches: next } as MediaQueryListEvent));
}

function Consumer() {
  const { mode, preference, themeId, themeIds, toggle, set, setPreference, setTheme } = useColorMode();
  const theme = useTheme();
  return (
    <div>
      <span data-testid="mode">{mode}</span>
      <span data-testid="preference">{preference}</span>
      <span data-testid="theme">{themeId}</span>
      <span data-testid="offered">{themeIds.join(',')}</span>
      <span data-testid="primary">{theme.palette.primary.main}</span>
      <button type="button" onClick={toggle}>
        toggle
      </button>
      <button type="button" onClick={() => set('dark')}>
        set-dark
      </button>
      <button type="button" onClick={() => set('light')}>
        set-light
      </button>
      <button type="button" onClick={() => setPreference('system')}>
        set-system
      </button>
      <button type="button" onClick={() => setTheme('ocean')}>
        ocean
      </button>
    </div>
  );
}

const brandingMock = (branding: { default_color_theme: string; default_color_mode: string; enabled_color_themes: string[] }) => ({
  request: { query: COLOR_THEME_BRANDING },
  result: { data: { branding: { __typename: 'Branding', ...branding } } },
});

const renderProvider = (mocks: ReturnType<typeof brandingMock>[] = []) =>
  // With no branding mock the provider keeps the bundled defaults (Violet, dark).
  render(
    <MockedProvider mocks={mocks}>
      <ColorModeProvider>
        <Consumer />
      </ColorModeProvider>
    </MockedProvider>
  );

beforeEach(() => {
  localStorage.clear();
  vi.restoreAllMocks();
});

afterEach(() => {
  localStorage.clear();
});

describe('ColorModeProvider', () => {
  it('opens on Violet in dark mode when nothing is saved, whatever the device says', () => {
    mockDevice(false);
    renderProvider();
    expect(screen.getByTestId('mode')).toHaveTextContent('dark');
    expect(screen.getByTestId('preference')).toHaveTextContent('dark');
    expect(screen.getByTestId('theme')).toHaveTextContent('violet');
    expect(screen.getByTestId('primary')).toHaveTextContent(colorThemes.violet.dark.primary);
    expect(screen.getByTestId('offered')).toHaveTextContent(Object.keys(colorThemes).join(','));
  });

  it('reads a saved light preference over the dark default', () => {
    localStorage.setItem(STORAGE_KEY, 'light');
    mockDevice(true);
    renderProvider();
    expect(screen.getByTestId('mode')).toHaveTextContent('light');
    expect(screen.getByTestId('primary')).toHaveTextContent(colorThemes.violet.light.primary);
  });

  it('follows the device on System, and changes with it', () => {
    localStorage.setItem(STORAGE_KEY, 'system');
    const flip = mockDevice(false);
    renderProvider();
    expect(screen.getByTestId('mode')).toHaveTextContent('light');
    flip(true);
    expect(screen.getByTestId('mode')).toHaveTextContent('dark');
  });

  it('toggle flips what is on screen into a fixed mode and persists it', () => {
    localStorage.setItem(STORAGE_KEY, 'light');
    renderProvider();
    act(() => {
      fireEvent.click(screen.getByText('toggle'));
    });
    expect(screen.getByTestId('mode')).toHaveTextContent('dark');
    expect(localStorage.getItem(STORAGE_KEY)).toBe('dark');
    act(() => {
      fireEvent.click(screen.getByText('toggle'));
    });
    expect(screen.getByTestId('mode')).toHaveTextContent('light');
    expect(localStorage.getItem(STORAGE_KEY)).toBe('light');
  });

  it('set and setPreference apply and persist a mode', () => {
    mockDevice(true);
    localStorage.setItem(STORAGE_KEY, 'light');
    renderProvider();
    act(() => {
      fireEvent.click(screen.getByText('set-dark'));
    });
    expect(localStorage.getItem(STORAGE_KEY)).toBe('dark');
    act(() => {
      fireEvent.click(screen.getByText('set-system'));
    });
    expect(screen.getByTestId('preference')).toHaveTextContent('system');
    expect(screen.getByTestId('mode')).toHaveTextContent('dark');
    expect(localStorage.getItem(STORAGE_KEY)).toBe('system');
  });

  it('switches the colour theme, repaints the primary colour and remembers it', () => {
    renderProvider();
    act(() => {
      fireEvent.click(screen.getByText('ocean'));
    });
    expect(screen.getByTestId('theme')).toHaveTextContent('ocean');
    expect(screen.getByTestId('primary')).toHaveTextContent(colorThemes.ocean.dark.primary);
    expect(localStorage.getItem(COLOR_THEME_KEY)).toBe('ocean');
  });

  it("takes Admin → Branding's default theme and mode when nothing is saved", async () => {
    mockDevice(false);
    renderProvider([brandingMock({ default_color_theme: 'emerald', default_color_mode: 'LIGHT', enabled_color_themes: [] })]);
    expect(await screen.findByText('emerald')).toBeInTheDocument();
    expect(screen.getByTestId('mode')).toHaveTextContent('light');
  });

  it('falls back to the default for a saved theme the admin no longer offers, or one that no longer exists', async () => {
    localStorage.setItem(COLOR_THEME_KEY, 'berry');
    renderProvider([brandingMock({ default_color_theme: 'teal', default_color_mode: 'DARK', enabled_color_themes: ['teal', 'ocean'] })]);
    expect(await screen.findByText('teal')).toBeInTheDocument();
    expect(screen.getByTestId('offered')).toHaveTextContent('violet,teal,ocean');
  });

  it('ignores a saved theme id the catalogue does not have', () => {
    localStorage.setItem(COLOR_THEME_KEY, 'rose');
    renderProvider();
    expect(screen.getByTestId('theme')).toHaveTextContent('violet');
  });
});

describe('useColorMode default context', () => {
  it('returns the bundled defaults and no-op callbacks outside a provider', () => {
    render(<Consumer />);
    expect(screen.getByTestId('mode')).toHaveTextContent('dark');
    expect(screen.getByTestId('theme')).toHaveTextContent('violet');
    act(() => {
      fireEvent.click(screen.getByText('toggle'));
      fireEvent.click(screen.getByText('set-light'));
      fireEvent.click(screen.getByText('set-system'));
      fireEvent.click(screen.getByText('ocean'));
    });
    expect(screen.getByTestId('mode')).toHaveTextContent('dark');
    expect(screen.getByTestId('theme')).toHaveTextContent('violet');
  });
});

describe('ColorModeProvider with a festive look', () => {
  const TOKEN_KEYS = ['bg', 'surface', 'soft', 'ink', 'muted', 'border', 'inputBorder', 'primary', 'primaryHover', 'primaryActive', 'onPrimary', 'accent', 'onAccent', 'brand', 'success', 'warning', 'error', 'info', 'onSemantic'];
  const palette = (primary: string) => ({ __typename: 'ThemeModeTokens', ...Object.fromEntries(TOKEN_KEYS.map((key) => [key, ''])), primary });

  const look = (colorMode: 'AUTO' | 'DARK') => ({
    __typename: 'OccasionTheme',
    key: 'halloween',
    name: 'Halloween',
    color_mode: colorMode,
    greeting: '',
    palette_light: palette('#FF7518'),
    palette_dark: palette('#FF7518'),
    particles: [],
    flyers: [],
    fireworks: { __typename: 'OccasionFireworks', enabled: false, colors: [], bursts_per_minute: 12, sparks: 28, radius: 90 },
    overlays: [],
    garland: { __typename: 'OccasionGarland', style: 'NONE', colors: [] },
  });

  function LockProbe() {
    const { mode, locked } = useColorMode();
    return <span data-testid="lock">{`${mode}:${locked ? 'locked' : 'free'}`}</span>;
  }

  const renderWithLook = (theme: ReturnType<typeof look> | null) =>
    render(
      <MockedProvider
        mocks={[
          {
            request: { query: OCCASION_LIVE, variables: { preview: null } },
            result: { data: { occasionLive: { __typename: 'OccasionLive', next_change_at: null, theme } } },
          },
        ]}
      >
        <ColorModeProvider>
          <LockProbe />
        </ColorModeProvider>
      </MockedProvider>
    );

  it('wears a look that pins dark mode whatever the viewer saved, and locks the toggles', async () => {
    localStorage.setItem(STORAGE_KEY, 'light');
    renderWithLook(look('DARK'));

    expect(await screen.findByText('dark:locked')).toBeInTheDocument();
  });

  it("keeps the viewer's own mode, unlocked, for a look that leaves the mode to them", async () => {
    localStorage.setItem(STORAGE_KEY, 'light');
    renderWithLook(look('AUTO'));

    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
    expect(screen.getByTestId('lock')).toHaveTextContent('light:free');
  });
});
