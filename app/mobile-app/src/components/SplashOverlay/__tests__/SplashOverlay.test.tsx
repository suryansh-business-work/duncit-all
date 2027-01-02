import { act, screen } from '@testing-library/react-native';
import { StyleSheet, useWindowDimensions } from 'react-native';
import { SPLASH_TIMING } from '@duncit/utils';
import { motion } from '@duncit/auth-tokens';

import { SplashOverlay } from '@/components/SplashOverlay';
import { SplashBoundary } from '@/components/SplashOverlay/SplashBoundary';
import { useBranding } from '@/hooks/useBranding';
import { useReduceMotion } from '@/hooks/useReduceMotion';
import { renderWithProviders } from '@/utils/test-utils';

jest.mock('@/hooks/useBranding');
jest.mock('@/hooks/useReduceMotion');
jest.mock('react-native/Libraries/Utilities/useWindowDimensions', () => ({
  __esModule: true,
  default: jest.fn(),
}));

const PHONE = 'https://cdn.duncit.com/phone.jpg';
const FOLD = 'https://cdn.duncit.com/fold.jpg';

const screenIs = (width: number, height: number) =>
  jest.mocked(useWindowDimensions).mockReturnValue({ width, height, scale: 1, fontScale: 1 });
const mockedUseBranding = jest.mocked(useBranding);

const brandingWith = (overrides: Record<string, unknown> = {}) =>
  ({
    data: {
      branding: {
        app_name: 'Duncit',
        logo_url: '',
        mobile_splash_url: '',
        mobile_splash_type: 'IMAGE',
        ...overrides,
      },
    },
    isLoading: false,
  }) as never;

const wait = (ms: number) => act(() => void jest.advanceTimersByTime(ms));
/** The fade is a second step: its effect starts only after the hold has rendered. */
const fadeOut = () => wait(motion.slide + 100);
const artArrives = () =>
  act(() => screen.getByTestId('splash-image').props.onLoad({ source: { width: 9, height: 20 } }));
const overlay = () => screen.queryByTestId('splash-overlay');
const caption = () => screen.getByTestId('splash-caption');

beforeEach(() => {
  jest.useFakeTimers();
  screenIs(390, 844);
  jest.mocked(useReduceMotion).mockReturnValue(false);
  mockedUseBranding.mockReturnValue(brandingWith());
});
afterEach(() => jest.useRealTimers());

describe('SplashOverlay', () => {
  it('opens as the OS splash left off, with the live loader already on it', () => {
    mockedUseBranding.mockReturnValue({ data: undefined, isLoading: true } as never);
    renderWithProviders(<SplashOverlay />);
    expect(screen.getByTestId('splash-launch-logo')).toBeOnTheScreen();
    expect(screen.queryByTestId('splash-image')).toBeNull();
    expect(screen.queryByTestId('splash-fog')).toBeNull();
    expect(screen.getAllByTestId('splash-step')).toHaveLength(4);
    expect(caption()).toHaveTextContent('Finding your people…');
  });

  it('fills the whole screen with the art and leaves once it has had its moment', () => {
    mockedUseBranding.mockReturnValue(brandingWith({ mobile_splash_url: PHONE }));
    const onDone = jest.fn();
    renderWithProviders(<SplashOverlay onDone={onDone} />);
    const image = screen.getByTestId('splash-image');
    // "contain" left red bands above and below on a tall phone.
    expect(image.props.contentFit).toBe('cover');
    expect(image.props.contentPosition).toEqual({ top: '50%', left: '50%' });

    // Still loading: the hold has not started.
    wait(SPLASH_TIMING.imageHold);
    fadeOut();
    expect(overlay()).toBeOnTheScreen();

    artArrives();
    expect(screen.getByTestId('splash-fog')).toBeOnTheScreen();
    wait(SPLASH_TIMING.imageHold);
    fadeOut();
    expect(overlay()).toBeNull();
    expect(onDone).toHaveBeenCalledTimes(1);
  });

  it('does not wait on art that failed to load', () => {
    mockedUseBranding.mockReturnValue(brandingWith({ mobile_splash_url: PHONE }));
    renderWithProviders(<SplashOverlay />);
    act(() => screen.getByTestId('splash-image').props.onError({ error: 'offline' }));
    wait(SPLASH_TIMING.imageHold);
    fadeOut();
    expect(overlay()).toBeNull();
  });

  it('never holds the app longer than the longest wait', () => {
    mockedUseBranding.mockReturnValue(brandingWith({ mobile_splash_url: PHONE }));
    renderWithProviders(<SplashOverlay />);
    wait(SPLASH_TIMING.max - 1);
    expect(overlay()).toBeOnTheScreen();
    wait(1);
    fadeOut();
    expect(overlay()).toBeNull();
  });

  it('stays up while the app is not ready, turning through its lines', () => {
    const onDone = jest.fn();
    const view = renderWithProviders(<SplashOverlay ready={false} onDone={onDone} />);
    wait(SPLASH_TIMING.caption);
    expect(caption()).toHaveTextContent('Lining up plans…');
    wait(SPLASH_TIMING.caption);
    expect(caption()).toHaveTextContent('Almost party time…');
    wait(SPLASH_TIMING.caption);
    expect(caption()).toHaveTextContent('Finding your people…');
    wait(SPLASH_TIMING.max);
    expect(overlay()).toBeOnTheScreen();

    view.rerender(<SplashOverlay ready onDone={onDone} />);
    fadeOut();
    expect(overlay()).toBeNull();
    expect(onDone).toHaveBeenCalledTimes(1);
  });

  it('does not report done when it is taken down in the middle of its fade', () => {
    const onDone = jest.fn();
    const view = renderWithProviders(<SplashOverlay onDone={onDone} />);
    wait(SPLASH_TIMING.imageHold);
    view.unmount();
    fadeOut();
    expect(onDone).not.toHaveBeenCalled();
  });

  it('leaves when the brand could not be read at all', () => {
    mockedUseBranding.mockReturnValue({ data: undefined, error: new Error('offline') } as never);
    renderWithProviders(<SplashOverlay />);
    expect(screen.getByTestId('splash-launch-logo')).toBeOnTheScreen();
    wait(SPLASH_TIMING.imageHold);
    fadeOut();
    expect(overlay()).toBeNull();
  });

  it('shows the brand logo when no art is set', () => {
    renderWithProviders(<SplashOverlay />);
    expect(screen.getByTestId('auth-logo-fallback')).toBeOnTheScreen();
    expect(screen.queryByTestId('splash-launch-logo')).toBeNull();
    expect(screen.getByTestId('splash-fog')).toBeOnTheScreen();
  });

  it('shows the fold art on an unfolded phone', () => {
    screenIs(673, 841);
    mockedUseBranding.mockReturnValue(
      brandingWith({
        mobile_splash_url: PHONE,
        mobile_splash_fold_url: FOLD,
        mobile_splash_fold_type: 'IMAGE',
      }),
    );
    renderWithProviders(<SplashOverlay />);
    const image = screen.getByTestId('splash-image');
    expect(image.props.source).toEqual({ uri: FOLD });
    expect(image.props.contentPosition).toEqual({ top: '50%', left: '50%' });
  });

  it('keeps the top of the phone art, and so its logo, on a wide screen with no fold art', () => {
    screenIs(673, 841);
    mockedUseBranding.mockReturnValue(brandingWith({ mobile_splash_url: PHONE }));
    renderWithProviders(<SplashOverlay />);
    expect(screen.getByTestId('splash-image').props.contentPosition).toEqual({
      top: '20%',
      left: '50%',
    });
  });

  it('gives a video its longer moment', () => {
    mockedUseBranding.mockReturnValue(
      brandingWith({ mobile_splash_url: PHONE, mobile_splash_type: 'VIDEO' }),
    );
    renderWithProviders(<SplashOverlay />);
    expect(screen.getByTestId('splash-video')).toBeOnTheScreen();
    wait(SPLASH_TIMING.imageHold);
    fadeOut();
    expect(overlay()).toBeOnTheScreen();
    wait(SPLASH_TIMING.videoHold);
    fadeOut();
    expect(overlay()).toBeNull();
  });

  it('keeps everything still for a reader who asked for less motion', () => {
    jest.mocked(useReduceMotion).mockReturnValue(true);
    mockedUseBranding.mockReturnValue(brandingWith({ mobile_splash_url: PHONE }));
    const onDone = jest.fn();
    const view = renderWithProviders(<SplashOverlay ready={false} onDone={onDone} />);
    artArrives();
    wait(SPLASH_TIMING.caption * 2);
    expect(caption()).toHaveTextContent('Finding your people…');
    const runner = StyleSheet.flatten(screen.getByTestId('splash-runner').props.style);
    expect(runner.transform).toEqual([{ translateX: 0 }]);
    const [step] = screen.getAllByTestId('splash-step');
    expect(StyleSheet.flatten(step?.props.style).transform).toEqual([
      { translateY: 0 },
      { scale: 1 },
    ]);
    // And it leaves at once, with no fade.
    wait(SPLASH_TIMING.imageHold);
    view.rerender(<SplashOverlay ready onDone={onDone} />);
    wait(50);
    expect(onDone).toHaveBeenCalledTimes(1);
  });

  it('gets out of the way when it breaks', () => {
    jest.spyOn(console, 'error').mockImplementation(() => undefined);
    mockedUseBranding.mockImplementation(() => {
      throw new Error('broken');
    });
    const onDone = jest.fn();
    renderWithProviders(<SplashOverlay onDone={onDone} />);
    expect(overlay()).toBeNull();
    expect(onDone).toHaveBeenCalledTimes(1);
    // With nobody to tell, it still only disappears.
    renderWithProviders(<SplashOverlay />);
    expect(overlay()).toBeNull();
    // React can report a crash with no component stack; it is still logged.
    const onFail = jest.fn();
    new SplashBoundary({ children: null, onFail }).componentDidCatch(new Error('broken'), {
      componentStack: null,
    });
    expect(onFail).toHaveBeenCalledTimes(1);
    jest.restoreAllMocks();
  });
});
