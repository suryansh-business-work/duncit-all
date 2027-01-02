import { render, screen, fireEvent } from '@testing-library/react';
import { ThemeProvider, createTheme } from '@mui/material';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import SessionFailureDialog from '../SessionFailureDialog';

const session = vi.hoisted(() => ({
  hasLoadFailure: false,
  error: null as Error | null,
  reloadApp: vi.fn(),
  logout: vi.fn(),
}));

vi.mock('@duncit/user-context', async (original) => ({
  ...(await original<typeof import('@duncit/user-context')>()),
  useUserData: () => session,
}));

const theme = createTheme({ palette: { primary: { main: '#aa0044' } } });
const renderDialog = () =>
  render(
    <ThemeProvider theme={theme}>
      <SessionFailureDialog />
    </ThemeProvider>,
  );

describe('SessionFailureDialog', () => {
  beforeEach(() => {
    session.hasLoadFailure = false;
    session.error = null;
    session.reloadApp.mockClear();
    session.logout.mockClear();
  });

  it('stays closed while the account data is fine', () => {
    renderDialog();
    expect(screen.queryByTestId('user-data-not-loaded-dialog')).not.toBeInTheDocument();
  });

  it('shows the failure with the surrounding theme colour and both recoveries', () => {
    session.hasLoadFailure = true;
    session.error = new Error('Network request failed');
    renderDialog();

    expect(screen.getByText('User data not loaded')).toBeInTheDocument();
    expect(screen.getByText('Network request failed')).toBeInTheDocument();
    const reload = screen.getByTestId('user-data-not-loaded-reload');
    // MUI paints a contained button through this variable; jsdom does not resolve var().
    expect(getComputedStyle(reload).getPropertyValue('--variant-containedBg')).toBe('#aa0044');

    fireEvent.click(reload);
    expect(session.reloadApp).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByTestId('user-data-not-loaded-logout'));
    expect(session.logout).toHaveBeenCalledTimes(1);
  });
});
