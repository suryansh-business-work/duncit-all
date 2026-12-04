import { beforeEach, describe, expect, it } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useTheme } from '@mui/material';
import { DuncitThemeProvider, type PortalColorThemes } from '@duncit/theme';
import { HeaderAppearance } from '../src/chrome/HeaderAppearance';

const accent = (main: string) => ({ light: '#eeeeee', main, hover: main, active: main });

const THEMES: PortalColorThemes = {
  ids: ['violet', 'ocean'],
  defaultId: 'violet',
  storageKey: 'test_color_theme',
  accentFor: (id, mode) => {
    if (id === 'ocean') return accent(mode === 'dark' ? '#1c5ea0' : '#2478cc');
    return accent(mode === 'dark' ? '#532f93' : '#693bba');
  },
};

function Primary() {
  return <span data-testid="primary">{useTheme().palette.primary.main}</span>;
}

beforeEach(() => localStorage.clear());

describe('HeaderAppearance', () => {
  it('keeps the one-tap light/dark switch in a portal without colour themes', async () => {
    render(
      <DuncitThemeProvider storageKey="mode_key" defaultMode="light">
        <HeaderAppearance />
      </DuncitThemeProvider>,
    );
    expect(screen.queryByTestId('shell-header-appearance')).toBeNull();
    await userEvent.click(screen.getByTestId('shell-header-color-mode'));
    expect(localStorage.getItem('mode_key')).toBe('dark');
    await userEvent.click(screen.getByTestId('shell-header-color-mode'));
    expect(localStorage.getItem('mode_key')).toBe('light');
  });

  it('opens Appearance with the mode and the colour themes in a portal that offers them', async () => {
    render(
      <DuncitThemeProvider storageKey="mode_key" defaultMode="light" colorThemes={THEMES}>
        <HeaderAppearance />
        <Primary />
      </DuncitThemeProvider>,
    );
    expect(screen.queryByTestId('shell-header-color-mode')).toBeNull();
    const button = screen.getByRole('button', { name: 'Appearance' });
    expect(button).toHaveAttribute('aria-expanded', 'false');
    await userEvent.click(button);
    const panel = screen.getByRole('dialog', { name: 'Appearance' });
    expect(within(panel).getByRole('radio', { name: 'Violet' })).toHaveAttribute('aria-checked', 'true');

    // The console theme derives its AA-safe primary from the accent, so the
    // painted colour is asserted to follow each choice rather than to equal it.
    const primary = () => screen.getByTestId('primary').textContent;
    const violetLight = primary();
    await userEvent.click(within(panel).getByRole('radio', { name: 'Ocean' }));
    expect(localStorage.getItem('test_color_theme')).toBe('ocean');
    const oceanLight = primary();
    expect(oceanLight).not.toBe(violetLight);

    await userEvent.click(within(panel).getByTestId('shell-appearance-mode-dark'));
    expect(localStorage.getItem('mode_key')).toBe('dark');
    expect(primary()).not.toBe(oceanLight);
  });

  it('closes the panel on Escape', async () => {
    render(
      <DuncitThemeProvider storageKey="mode_key" colorThemes={THEMES}>
        <HeaderAppearance />
      </DuncitThemeProvider>,
    );
    await userEvent.click(screen.getByRole('button', { name: 'Appearance' }));
    expect(screen.getByTestId('shell-appearance-panel')).toBeInTheDocument();
    await userEvent.keyboard('{Escape}');
    expect(screen.queryByTestId('shell-appearance-panel')).toBeNull();
  });
});
