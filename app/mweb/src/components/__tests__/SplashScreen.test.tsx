import '@testing-library/jest-dom/vitest';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import SplashScreen from '../SplashScreen';

const assets = vi.hoisted(() => ({ current: {} as Record<string, string> }));
vi.mock('../../hooks/useBrandingAssets', () => ({ useBrandingAssets: () => assets.current }));

const NONE = { appName: 'Duncit', logoUrl: '', splashUrl: '', splashType: 'IMAGE', splashFoldUrl: '', splashFoldType: 'IMAGE' };
const PHONE = 'https://cdn.test/phone.jpg';
const FOLD = 'https://cdn.test/fold.mp4';

const windowIs = (width: number, height: number) => {
  vi.stubGlobal('innerWidth', width);
  vi.stubGlobal('innerHeight', height);
};
const splash = () => screen.getByRole('status', { name: 'Loading Duncit' });

beforeEach(() => windowIs(360, 800));
afterEach(() => vi.unstubAllGlobals());

describe('SplashScreen', () => {
  it('fills a phone with the ordinary splash', () => {
    assets.current = { ...NONE, splashUrl: PHONE, splashFoldUrl: FOLD, splashFoldType: 'VIDEO' };
    render(<SplashScreen />);
    const image = screen.getByRole('img', { name: 'Duncit' });
    expect(image).toHaveAttribute('src', PHONE);
    expect(image).toHaveStyle({ objectFit: 'cover', width: '100%', height: '100%' });
  });

  it('fills an unfolded phone with the fold splash, in its own type', () => {
    windowIs(673, 841);
    assets.current = { ...NONE, splashUrl: PHONE, splashFoldUrl: FOLD, splashFoldType: 'VIDEO' };
    render(<SplashScreen />);
    expect(splash().querySelector('video')).toHaveAttribute('src', FOLD);
    expect(screen.queryByRole('img')).not.toBeInTheDocument();
  });

  it('shows the logo when no splash is set, and the name without a logo', () => {
    assets.current = { ...NONE, logoUrl: 'https://cdn.test/logo.svg' };
    const { unmount } = render(<SplashScreen />);
    expect(screen.getByRole('img', { name: 'Duncit' })).toHaveAttribute('src', 'https://cdn.test/logo.svg');
    unmount();
    assets.current = NONE;
    render(<SplashScreen />);
    expect(splash()).toHaveTextContent('Duncit');
  });
});
