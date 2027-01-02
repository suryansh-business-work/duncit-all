import '@testing-library/jest-dom/vitest';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, render, screen } from '@testing-library/react';
import { motion } from '@duncit/auth-tokens';
import { SPLASH_TIMING } from '@duncit/utils';
import BootSplash from '../BootSplash';

vi.mock('../../../hooks/useBrandingAssets', () => ({
  useBrandingAssets: () => ({ loading: false, appName: 'Duncit', logoUrl: '', splashUrl: '', splashType: 'IMAGE', splashFoldUrl: '', splashFoldType: 'IMAGE' }),
}));

const wait = (ms: number) => act(() => void vi.advanceTimersByTime(ms));

beforeEach(() => {
  vi.useFakeTimers();
  sessionStorage.clear();
});
afterEach(() => vi.useRealTimers());

describe('BootSplash', () => {
  it('shows the splash on the first visit of a session and remembers it has', () => {
    const { unmount } = render(<BootSplash />);
    expect(screen.getByTestId('splash-screen')).toBeInTheDocument();
    wait(SPLASH_TIMING.imageHold);
    wait(motion.slide);
    expect(screen.queryByTestId('splash-screen')).not.toBeInTheDocument();
    expect(sessionStorage.getItem('duncit_splash_shown')).toBe('1');
    unmount();

    render(<BootSplash />);
    expect(screen.queryByTestId('splash-screen')).not.toBeInTheDocument();
  });
});
