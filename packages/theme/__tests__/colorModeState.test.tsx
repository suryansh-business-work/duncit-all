import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useTheme } from '@mui/material';
import { DuncitThemeProvider, useColorMode, type PortalColorThemes } from '../src/DuncitThemeProvider';
import type { AccentColors } from '../src/types';

const accent = (main: string): AccentColors => ({ light: '#eeeeee', main, hover: main, active: main });

const THEMES: PortalColorThemes = {
  ids: ['violet', 'ocean'],
  defaultId: 'violet',
  storageKey: 'crm_color_theme',
  accentFor: (id, mode) => {
    if (id === 'ocean') return accent(mode === 'dark' ? '#1c5ea0' : '#2478cc');
    return accent(mode === 'dark' ? '#532f93' : '#693bba');
  },
};

let deviceListener: ((event: MediaQueryListEvent) => void) | null = null;

function mockDevice(dark: boolean) {
  vi.spyOn(globalThis, 'matchMedia').mockReturnValue({
    matches: dark,
    addEventListener: (_: string, fn: (event: MediaQueryListEvent) => void) => {
      deviceListener = fn;
    },
    removeEventListener: vi.fn(),
  } as unknown as MediaQueryList);
}

function Probe() {
  const state = useColorMode();
  const theme = useTheme();
  return (
    <div>
      <span data-testid="state">{`${state.mode}|${state.preference}|${state.colorTheme}|${state.colorThemeIds.join(',')}`}</span>
      <span data-testid="primary">{theme.palette.primary.main}</span>
      <span data-testid="swatches">{JSON.stringify(state.colorThemeColors)}</span>
      <button type="button" onClick={() => state.setPreference('system')}>system</button>
      <button type="button" onClick={() => state.setColorTheme('ocean')}>ocean</button>
      <button type="button" onClick={state.toggle}>toggle</button>
    </div>
  );
}

const text = () => screen.getByTestId('state').textContent;

beforeEach(() => {
  localStorage.clear();
  deviceListener = null;
});

afterEach(() => vi.restoreAllMocks());

describe('DuncitThemeProvider colour mode', () => {
  it('follows the device on System, persists it, and changes with the device', async () => {
    mockDevice(false);
    render(
      <DuncitThemeProvider storageKey="k" defaultMode="dark">
        <Probe />
      </DuncitThemeProvider>,
    );
    expect(text()).toBe('dark|dark|null|');
    await userEvent.click(screen.getByText('system'));
    expect(text()).toBe('light|system|null|');
    expect(localStorage.getItem('k')).toBe('system');
    act(() => deviceListener?.({ matches: true } as MediaQueryListEvent));
    expect(text()).toBe('dark|system|null|');
  });

  it('restores a saved System choice', () => {
    mockDevice(true);
    localStorage.setItem('k', 'system');
    render(
      <DuncitThemeProvider storageKey="k">
        <Probe />
      </DuncitThemeProvider>,
    );
    expect(text()).toBe('dark|system|null|');
  });

  it('ignores a colour-theme pick in a portal that offers none', async () => {
    render(
      <DuncitThemeProvider storageKey="k">
        <Probe />
      </DuncitThemeProvider>,
    );
    await userEvent.click(screen.getByText('ocean'));
    expect(text()).toContain('|null|');
    expect(localStorage.length).toBe(0);
  });
});

describe('DuncitThemeProvider colour themes (the CRM portal)', () => {
  it("opens on the default theme and paints its accent for the mode", () => {
    render(
      <DuncitThemeProvider storageKey="k" defaultMode="light" colorThemes={THEMES}>
        <Probe />
      </DuncitThemeProvider>,
    );
    expect(text()).toBe('light|light|violet|violet,ocean');
    expect(screen.getByTestId('primary')).toHaveTextContent(THEMES.accentFor('violet', 'light').main);
    expect(JSON.parse(screen.getByTestId('swatches').textContent ?? '')).toEqual({ violet: '#693bba', ocean: '#2478cc' });
  });

  it('switches theme, repaints, remembers it, and repaints again for dark', async () => {
    render(
      <DuncitThemeProvider storageKey="k" defaultMode="light" colorThemes={THEMES}>
        <Probe />
      </DuncitThemeProvider>,
    );
    await userEvent.click(screen.getByText('ocean'));
    expect(text()).toBe('light|light|ocean|violet,ocean');
    expect(localStorage.getItem('crm_color_theme')).toBe('ocean');
    const lightFill = screen.getByTestId('primary').textContent;
    await userEvent.click(screen.getByText('toggle'));
    expect(text()).toBe('dark|dark|ocean|violet,ocean');
    expect(JSON.parse(screen.getByTestId('swatches').textContent ?? '')).toEqual({ violet: '#532f93', ocean: '#1c5ea0' });
    expect(screen.getByTestId('primary').textContent).not.toBe(lightFill);
  });

  it('restores a saved theme, and falls back to the default for one no longer offered', () => {
    localStorage.setItem('crm_color_theme', 'ocean');
    const { unmount } = render(
      <DuncitThemeProvider storageKey="k" colorThemes={THEMES}>
        <Probe />
      </DuncitThemeProvider>,
    );
    expect(text()).toContain('|ocean|');
    unmount();
    localStorage.setItem('crm_color_theme', 'rose');
    render(
      <DuncitThemeProvider storageKey="k" colorThemes={THEMES}>
        <Probe />
      </DuncitThemeProvider>,
    );
    expect(text()).toContain('|violet|');
  });
});

describe('useColorMode outside a provider', () => {
  it('answers light, no theme, and callbacks that change nothing', async () => {
    render(<Probe />);
    expect(text()).toBe('light|light|null|');
    await userEvent.click(screen.getByText('system'));
    await userEvent.click(screen.getByText('ocean'));
    await userEvent.click(screen.getByText('toggle'));
    expect(text()).toBe('light|light|null|');
  });
});
