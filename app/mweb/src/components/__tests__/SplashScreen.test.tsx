import '@testing-library/jest-dom/vitest';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { motion } from '@duncit/auth-tokens';
import { SPLASH_TIMING } from '@duncit/utils';
import SplashScreen from '../SplashScreen';

const assets = vi.hoisted(() => ({ current: {} as Record<string, string | boolean> }));
vi.mock('../../hooks/useBrandingAssets', () => ({ useBrandingAssets: () => assets.current }));

const NONE = { loading: false, appName: 'Duncit', logoUrl: '', splashUrl: '', splashType: 'IMAGE', splashFoldUrl: '', splashFoldType: 'IMAGE' };
const PHONE = 'https://cdn.test/phone.jpg';
const FOLD = 'https://cdn.test/fold.mp4';

const windowIs = (width: number, height: number) => {
  vi.stubGlobal('innerWidth', width);
  vi.stubGlobal('innerHeight', height);
};
const lessMotion = () =>
  vi.stubGlobal('matchMedia', (query: string) => ({
    matches: query === '(prefers-reduced-motion: reduce)',
    media: query,
    addListener: () => undefined,
    removeListener: () => undefined,
    addEventListener: () => undefined,
    removeEventListener: () => undefined,
  }));
const wait = (ms: number) => act(() => void vi.advanceTimersByTime(ms));
const splash = () => screen.getByRole('status', { name: 'Loading Duncit' });
const art = () => screen.getByRole('img', { name: 'Duncit' });
const draw = () => {
  const onDone = vi.fn();
  render(<SplashScreen onDone={onDone} />);
  return onDone;
};

beforeEach(() => {
  vi.useFakeTimers();
  windowIs(360, 800);
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('SplashScreen', () => {
  it('fills a phone with the ordinary splash, shown once it has loaded', () => {
    assets.current = { ...NONE, splashUrl: PHONE, splashFoldUrl: FOLD, splashFoldType: 'VIDEO' };
    draw();
    expect(art()).toHaveAttribute('src', PHONE);
    expect(art()).toHaveStyle({ objectFit: 'cover', width: '100%', height: '100%', objectPosition: '50% 50%', opacity: '0' });
    // Nothing but the red and the wordmark until then, as index.html left it.
    expect(screen.queryByTestId('splash-fog')).not.toBeInTheDocument();
    expect(splash().querySelector('img[src="/duncit-wordmark.png"]')).not.toBeNull();

    fireEvent.load(art());
    expect(art()).toHaveStyle({ opacity: '1' });
    expect(screen.getByTestId('splash-fog')).toBeInTheDocument();
  });

  it('leaves once the art has had its moment, fading first', () => {
    assets.current = { ...NONE, splashUrl: PHONE };
    const onDone = draw();
    fireEvent.load(art());
    wait(SPLASH_TIMING.imageHold - 1);
    expect(splash()).toHaveStyle({ opacity: '1' });
    wait(1);
    expect(splash()).toHaveStyle({ opacity: '0' });
    expect(onDone).not.toHaveBeenCalled();
    wait(motion.slide);
    expect(onDone).toHaveBeenCalledTimes(1);
  });

  it('never waits longer than the longest wait for art that does not come', () => {
    assets.current = { ...NONE, splashUrl: PHONE };
    const onDone = draw();
    wait(SPLASH_TIMING.max - 1);
    expect(onDone).not.toHaveBeenCalled();
    wait(1);
    wait(motion.slide);
    expect(onDone).toHaveBeenCalledTimes(1);
  });

  it('keeps the wordmark, not a broken picture, when the art fails', () => {
    assets.current = { ...NONE, splashUrl: PHONE };
    const onDone = draw();
    expect(art()).toHaveAttribute('data-fallback', '1');
    fireEvent.error(art());
    expect(screen.queryByRole('img', { name: 'Duncit' })).not.toBeInTheDocument();
    expect(splash().querySelector('img[src="/duncit-wordmark.png"]')).not.toBeNull();
    wait(SPLASH_TIMING.imageHold);
    wait(motion.slide);
    expect(onDone).toHaveBeenCalledTimes(1);
  });

  it('keeps the top of the phone art, and so its logo, on a wide window with no fold art', () => {
    windowIs(673, 841);
    assets.current = { ...NONE, splashUrl: PHONE };
    draw();
    expect(art()).toHaveStyle({ objectPosition: '50% 20%' });
  });

  it('fills an unfolded phone with the fold splash, in its own type, for a video’s longer moment', () => {
    windowIs(673, 841);
    assets.current = { ...NONE, splashUrl: PHONE, splashFoldUrl: FOLD, splashFoldType: 'VIDEO' };
    const onDone = draw();
    expect(splash().querySelector('video')).toHaveAttribute('src', FOLD);
    expect(screen.queryByRole('img', { name: 'Duncit' })).not.toBeInTheDocument();
    wait(SPLASH_TIMING.imageHold);
    wait(motion.slide);
    expect(onDone).not.toHaveBeenCalled();
    wait(SPLASH_TIMING.videoHold);
    wait(motion.slide);
    expect(onDone).toHaveBeenCalledTimes(1);
  });

  it('holds the wordmark while the brand is still being read', () => {
    assets.current = { ...NONE, loading: true };
    const onDone = draw();
    expect(splash().querySelector('img[src="/duncit-wordmark.png"]')).not.toBeNull();
    expect(screen.queryByText('Duncit')).not.toBeInTheDocument();
    wait(SPLASH_TIMING.imageHold);
    wait(motion.slide);
    expect(onDone).not.toHaveBeenCalled();
  });

  it('shows the logo when no splash is set, and the name without a logo', () => {
    assets.current = { ...NONE, logoUrl: 'https://cdn.test/logo.svg' };
    const { unmount } = render(<SplashScreen onDone={vi.fn()} />);
    expect(art()).toHaveAttribute('src', 'https://cdn.test/logo.svg');
    unmount();
    assets.current = NONE;
    draw();
    expect(splash()).toHaveTextContent('Duncit');
  });

  it('draws the live loader and turns through its lines', () => {
    assets.current = NONE;
    draw();
    const caption = () => screen.getByTestId('splash-caption');
    expect(screen.getAllByTestId('splash-step')).toHaveLength(4);
    expect(getComputedStyle(screen.getByTestId('splash-runner')).animation).toContain('infinite');
    expect(caption()).toHaveTextContent('Finding your people…');
    wait(SPLASH_TIMING.caption);
    expect(caption()).toHaveTextContent('Lining up plans…');
    wait(SPLASH_TIMING.caption);
    expect(caption()).toHaveTextContent('Almost party time…');
  });

  it('keeps everything still for a visitor who asked for less motion, and leaves without a fade', () => {
    lessMotion();
    assets.current = { ...NONE, splashUrl: PHONE };
    const onDone = draw();
    fireEvent.load(art());
    expect(getComputedStyle(art()).animation).toBe('none');
    expect(getComputedStyle(screen.getByTestId('splash-runner')).animation).toBe('none');
    wait(SPLASH_TIMING.caption);
    expect(screen.getByTestId('splash-caption')).toHaveTextContent('Finding your people…');
    wait(SPLASH_TIMING.imageHold);
    wait(1);
    expect(onDone).toHaveBeenCalledTimes(1);
  });
});
