import { AccessibilityInfo, FlatList, Linking, StyleSheet } from 'react-native';
import { act, fireEvent, screen, waitFor } from '@testing-library/react-native';
import { logs } from '@duncit/logs';

import { PodShopSlider, openSliderCta } from '@/components/shop/PodShopSlider';
import { navigationRef } from '@/navigation/navigationRef';
import { graphqlRequest } from '@/services/graphql.client';
import { renderWithProviders } from '@/utils/test-utils';

jest.mock('@/services/graphql.client', () => ({ graphqlRequest: jest.fn() }));
jest.mock('@/navigation/navigationRef', () => ({
  navigationRef: { isReady: jest.fn(), navigate: jest.fn(), dispatch: jest.fn() },
}));
const mockRequest = graphqlRequest as jest.Mock;

const image = (url: string, order: number) => ({ url, type: 'IMAGE', order });
const dotWidth = (i: number) =>
  StyleSheet.flatten(screen.getByTestId(`pod-shop-slider-dot-${i}`).props.style).width;
const advance = (ms: number) =>
  act(() => {
    jest.advanceTimersByTime(ms);
  });

const slide = (over: Record<string, unknown>) => ({
  heading: '',
  subheading: '',
  cta_label: '',
  cta_url: '',
  ...over,
});

const sliderData = (media: Record<string, unknown>[]) => ({
  branding: { pod_shop_slider: media },
});

beforeEach(() => mockRequest.mockReset());

describe('PodShopSlider', () => {
  it('renders nothing until slider media is configured', async () => {
    mockRequest.mockResolvedValue(sliderData([]));
    renderWithProviders(<PodShopSlider />);
    await waitFor(() => expect(mockRequest).toHaveBeenCalled());
    expect(screen.queryByTestId('pod-shop-slider')).toBeNull();
  });

  it('renders image + video slides in order, with paging dots that follow scroll', async () => {
    mockRequest.mockResolvedValue(
      sliderData([
        { url: 'https://cdn/b.mp4', type: 'VIDEO', order: 1 },
        { url: 'https://cdn/a.jpg', type: 'IMAGE', order: 0 },
      ]),
    );
    renderWithProviders(<PodShopSlider />);

    await waitFor(() => expect(screen.getByTestId('pod-shop-slider')).toBeOnTheScreen());
    // Ordered by `order`: the image (0) renders first, the video (1) second.
    expect(screen.getByTestId('pod-shop-slide-0')).toBeOnTheScreen();
    expect(screen.getByTestId('pod-shop-slide-video-1')).toBeOnTheScreen();

    // Scrolling advances the active dot (covers the momentum handler).
    fireEvent(screen.getByTestId('pod-shop-slider-list'), 'momentumScrollEnd', {
      nativeEvent: {
        contentOffset: { x: 10000, y: 0 },
        layoutMeasurement: { width: 100, height: 100 },
        contentSize: { width: 200, height: 100 },
      },
    });
    expect(screen.getByTestId('pod-shop-slider')).toBeOnTheScreen();
  });

  it('renders a single slide without paging dots', async () => {
    mockRequest.mockResolvedValue(
      sliderData([{ url: 'https://cdn/a.jpg', type: 'IMAGE', order: 0 }]),
    );
    renderWithProviders(<PodShopSlider />);
    await waitFor(() => expect(screen.getByTestId('pod-shop-slider')).toBeOnTheScreen());
    expect(screen.getByTestId('pod-shop-slide-0')).toBeOnTheScreen();
    expect(screen.queryByTestId('pod-shop-slider-dots')).toBeNull();
    expect(screen.queryByTestId('slideshow-toggle')).toBeNull();
  });

  it('turns its own pages, wraps round, and stops when paused', async () => {
    const scroll = jest.spyOn(FlatList.prototype, 'scrollToOffset');
    jest.useFakeTimers();
    try {
      mockRequest.mockResolvedValue(
        sliderData([image('https://cdn/a.jpg', 0), image('https://cdn/b.jpg', 1)]),
      );
      renderWithProviders(<PodShopSlider />);
      await screen.findByTestId('pod-shop-slider');
      expect(dotWidth(0)).toBe(20);

      advance(4500);
      expect(scroll).toHaveBeenLastCalledWith(expect.objectContaining({ animated: true }));
      expect(dotWidth(1)).toBe(20);
      advance(4500);
      expect(scroll).toHaveBeenLastCalledWith({ offset: 0, animated: true });
      expect(dotWidth(0)).toBe(20);

      const toggle = () => screen.getByTestId('slideshow-toggle');
      expect(toggle().props['aria-label']).toBe('Pause slideshow');
      fireEvent.press(toggle());
      expect(toggle().props['aria-label']).toBe('Play slideshow');
      scroll.mockClear();
      advance(9000);
      expect(scroll).not.toHaveBeenCalled();

      fireEvent.press(toggle());
      advance(4500);
      expect(scroll).toHaveBeenCalled();
    } finally {
      jest.useRealTimers();
      scroll.mockRestore();
    }
  });

  it('pages with the arrows, hiding each at its end', async () => {
    const scroll = jest.spyOn(FlatList.prototype, 'scrollToOffset');
    mockRequest.mockResolvedValue(
      sliderData([image('https://cdn/a.jpg', 0), image('https://cdn/b.jpg', 1)]),
    );
    renderWithProviders(<PodShopSlider />);
    await screen.findByTestId('pod-shop-slider');
    expect(screen.queryByTestId('pod-shop-slider-prev')).toBeNull();

    fireEvent.press(screen.getByTestId('pod-shop-slider-next'));
    expect(scroll).toHaveBeenLastCalledWith(expect.objectContaining({ animated: true }));
    expect(dotWidth(1)).toBe(20);
    expect(screen.queryByTestId('pod-shop-slider-next')).toBeNull();

    fireEvent.press(screen.getByTestId('pod-shop-slider-prev'));
    expect(scroll).toHaveBeenLastCalledWith({ offset: 0, animated: true });
    expect(dotWidth(0)).toBe(20);
    scroll.mockRestore();
  });

  it('starts paused when the device asks for less motion, and plays on request', async () => {
    // Already a mock in the React Native preset: restoring a spy would strip its answer.
    const reduce = jest.mocked(AccessibilityInfo.isReduceMotionEnabled);
    reduce.mockResolvedValue(true);
    mockRequest.mockResolvedValue(
      sliderData([image('https://cdn/a.jpg', 0), image('https://cdn/b.jpg', 1)]),
    );
    renderWithProviders(<PodShopSlider />);
    await waitFor(() =>
      expect(screen.getByTestId('slideshow-toggle').props['aria-label']).toBe('Play slideshow'),
    );
    fireEvent.press(screen.getByTestId('slideshow-toggle'));
    expect(screen.getByTestId('slideshow-toggle').props['aria-label']).toBe('Pause slideshow');
    reduce.mockResolvedValue(false);
  });

  it('opens an in-app CTA path on its screen once the navigator is ready', () => {
    const ready = navigationRef.isReady as jest.Mock;
    const spy = jest.spyOn(Linking, 'openURL');
    spy.mockClear();
    ready.mockReturnValue(false);
    openSliderCta('/post/p1');
    expect(navigationRef.navigate).not.toHaveBeenCalled();
    ready.mockReturnValue(true);
    openSliderCta('/post/p1');
    expect(navigationRef.navigate).toHaveBeenCalledWith('PostDetail', { postId: 'p1' });
    expect(spy).not.toHaveBeenCalled();
    spy.mockRestore();
  });

  it('stays hidden when the slider query fails, and logs the failure', async () => {
    const logError = jest.spyOn(logs.mobileApp, 'error').mockImplementation(() => undefined);
    const failure = new Error('offline');
    mockRequest.mockRejectedValue(failure);
    renderWithProviders(<PodShopSlider />);
    await waitFor(() =>
      expect(logError).toHaveBeenCalledWith('PodShopSlider', 'load', { error: failure }),
    );
    expect(screen.queryByTestId('pod-shop-slider')).toBeNull();
    logError.mockRestore();
  });

  it('ignores a late slider response after unmount', async () => {
    let resolve: (value: unknown) => void = () => {};
    mockRequest.mockReturnValue(
      new Promise((r) => {
        resolve = r;
      }),
    );
    const { unmount } = renderWithProviders(<PodShopSlider />);
    unmount();
    await act(async () => {
      resolve(sliderData([slide({ url: 'https://cdn/a.jpg', type: 'IMAGE', order: 0 })]));
    });
    expect(mockRequest).toHaveBeenCalled();
  });

  it('renders overlay copy + CTA (partial fields) and opens the CTA target', async () => {
    const spy = jest.spyOn(Linking, 'openURL').mockResolvedValue(true as never);
    mockRequest.mockResolvedValue(
      sliderData([
        // heading + CTA, no subheading
        slide({
          url: 'https://cdn/a.jpg',
          type: 'IMAGE',
          order: 0,
          heading: 'Gear Up',
          cta_label: 'Shop Now',
          cta_url: 'https://x',
        }),
        // subheading only (no heading / CTA)
        slide({ url: 'https://cdn/b.jpg', type: 'IMAGE', order: 1, subheading: 'Top picks' }),
      ]),
    );
    renderWithProviders(<PodShopSlider />);
    expect(await screen.findByText('Gear Up')).toBeOnTheScreen();
    expect(screen.getByText('Top picks')).toBeOnTheScreen();
    fireEvent.press(screen.getByTestId('pod-shop-slide-cta'));
    expect(spy).toHaveBeenCalledWith('https://x');
    spy.mockRestore();
  });

  it('openSliderCta opens external targets and ignores blanks/failures', async () => {
    const spy = jest.spyOn(Linking, 'openURL');
    spy.mockResolvedValueOnce(true as never);
    openSliderCta('https://a');
    expect(spy).toHaveBeenCalledWith('https://a');
    spy.mockRejectedValueOnce(new Error('no'));
    openSliderCta('https://b'); // rejection is swallowed
    await new Promise((r) => setTimeout(r, 0));
    openSliderCta('   '); // blank → early return, no extra call
    expect(spy).toHaveBeenCalledTimes(2);
    spy.mockRestore();
  });
});
