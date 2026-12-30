import { AccessibilityInfo, Animated } from 'react-native';
import { act, screen } from '@testing-library/react-native';

import { BootScreen } from '../BootScreen';
import { useBranding } from '@/hooks/useBranding';
import { renderWithProviders } from '@/utils/test-utils';

jest.mock('@/hooks/useBranding', () => ({ useBranding: jest.fn() }));

const branding = useBranding as jest.Mock;
const start = jest.fn();
const stop = jest.fn();

const settle = async () => act(async () => undefined);

beforeEach(() => {
  jest.clearAllMocks();
  branding.mockReturnValue({ data: undefined });
  jest.spyOn(Animated, 'loop').mockReturnValue({ start, stop, reset: jest.fn() });
  jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(false);
});

afterEach(() => jest.restoreAllMocks());

describe('BootScreen', () => {
  it('is announced as loading and breathes the wordmark until it leaves', async () => {
    const view = renderWithProviders(<BootScreen />);
    await settle();
    expect(screen.getByTestId('boot-screen').props['aria-busy']).toBe(true);
    expect(screen.getByTestId('auth-wordmark')).toBeTruthy();
    expect(screen.queryByTestId('boot-backdrop')).toBeNull();
    expect(start).toHaveBeenCalled();
    view.unmount();
    expect(stop).toHaveBeenCalled();
  });

  it('holds the wordmark still when the device asks for less motion', async () => {
    jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(true);
    renderWithProviders(<BootScreen />);
    await settle();
    // The one loop started before the setting was read is stopped, not restarted.
    expect(start).toHaveBeenCalledTimes(1);
    expect(stop).toHaveBeenCalledTimes(1);
  });

  it('shows Admin’s login picture behind it when that hero is on', async () => {
    branding.mockReturnValue({
      data: {
        branding: {
          app_name: 'Duncit',
          login_background_image_enabled: true,
          login_background_image_url: 'https://cdn.test/hero.jpg',
        },
      },
    });
    renderWithProviders(<BootScreen />);
    await settle();
    expect(screen.getByTestId('boot-backdrop').props.source).toEqual({
      uri: 'https://cdn.test/hero.jpg',
    });
  });
});
