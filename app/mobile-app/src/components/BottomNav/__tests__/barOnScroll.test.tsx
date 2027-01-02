import type { ComponentProps } from 'react';
import { act, fireEvent, renderHook, screen, waitFor } from '@testing-library/react-native';
import { AccessibilityInfo, Text } from 'react-native';

import { BarScrollProvider, BottomNav, useBarScroll, useBarSlide } from '@/components/BottomNav';
import { FeedList } from '@/components/FeedList';
import { RefreshScrollView } from '@/components/PullToRefresh/RefreshScrollView';
import { TabScreen } from '@/components/TabScreen';
import { useScreenReader } from '@/hooks/useScreenReader';
import { useBottomBarStore } from '@/stores/bottom-bar.store';
import { renderWithProviders } from '@/utils/test-utils';

let mockRoute = 'HomeTab';
jest.mock('@react-navigation/native', () => ({
  useRoute: () => ({ name: mockRoute }),
  useNavigation: () => ({ navigate: jest.fn(), canGoBack: () => false }),
}));
jest.mock('@/components/AppHeader', () => ({ AppHeader: () => null }));
jest.mock('@/components/AppBackground', () => ({ AppBackground: () => null }));
jest.mock('@/components/SuperCategoryTabs', () => ({ SuperCategoryTabs: () => null }));
jest.mock('@/hooks/useComingSoonCity', () => ({ useComingSoonCity: () => false }));

/** A scroll event `y` down a page that can move 1200. */
const scrollTo = (y: number) => ({
  nativeEvent: {
    contentOffset: { x: 0, y },
    contentSize: { height: 2000, width: 390 },
    layoutMeasurement: { height: 800, width: 390 },
  },
});
const hidden = () => useBottomBarStore.getState().hidden;

let screenReaderOn: boolean;
beforeEach(() => {
  mockRoute = 'HomeTab';
  screenReaderOn = false;
  useBottomBarStore.getState().show();
  jest
    .spyOn(AccessibilityInfo, 'isScreenReaderEnabled')
    .mockImplementation(() => Promise.resolve(screenReaderOn));
});
afterEach(() => jest.restoreAllMocks());

describe('useScreenReader', () => {
  it('reads the setting, follows it, and stops on unmount', async () => {
    screenReaderOn = true;
    const remove = jest.fn();
    let change: (on: boolean) => void = () => undefined;
    jest.spyOn(AccessibilityInfo, 'addEventListener').mockImplementation(((
      _name: string,
      handler: (on: boolean) => void,
    ) => {
      change = handler;
      return { remove };
    }) as never);
    const view = renderHook(() => useScreenReader());

    await waitFor(() => expect(view.result.current).toBe(true));
    act(() => change(false));
    expect(view.result.current).toBe(false);

    view.unmount();
    expect(remove).toHaveBeenCalled();
  });

  it('stays off when the setting cannot be read', async () => {
    jest.spyOn(AccessibilityInfo, 'isScreenReaderEnabled').mockRejectedValue(new Error('no'));
    const view = renderHook(() => useScreenReader());

    await act(async () => undefined);

    expect(view.result.current).toBe(false);
  });
});

describe('the bottom menu following a page', () => {
  function Page({ own }: Readonly<{ own: () => void }>) {
    const onScroll = useBarScroll(own);
    return (
      <Text testID="page" onPress={() => onScroll?.(scrollTo(400) as never)}>
        page
      </Text>
    );
  }

  it.each([
    [true, true],
    [false, false],
  ])('following=%s hides=%s, and the page still hears its scroll', (on, hides) => {
    const own = jest.fn();
    renderWithProviders(
      <BarScrollProvider on={on}>
        <Page own={own} />
      </BarScrollProvider>,
    );

    fireEvent.press(screen.getByTestId('page'));

    expect(hidden()).toBe(hides);
    expect(own).toHaveBeenCalledTimes(1);
  });

  it('is followed by a feed list', () => {
    renderWithProviders(
      <BarScrollProvider on>
        <FeedList
          testID="feed"
          data={['a']}
          keyExtractor={(item: string) => item}
          renderItem={(item: string) => <Text>{item}</Text>}
          isLoading={false}
          isEmpty={false}
          emptyText="none"
        />
      </BarScrollProvider>,
    );

    fireEvent.scroll(screen.getByTestId('feed'), scrollTo(400));
    expect(hidden()).toBe(true);
    fireEvent.scroll(screen.getByTestId('feed'), scrollTo(300));
    expect(hidden()).toBe(false);
  });

  it('is followed by a page that scrolls down, never by a sideways rail', () => {
    renderWithProviders(
      <BarScrollProvider on>
        <RefreshScrollView testID="rail" horizontal />
        <RefreshScrollView testID="down" />
      </BarScrollProvider>,
    );

    fireEvent.scroll(screen.getByTestId('rail'), scrollTo(400));
    expect(hidden()).toBe(false);
    fireEvent.scroll(screen.getByTestId('down'), scrollTo(400));
    expect(hidden()).toBe(true);
  });

  it.each([
    ['HomeTab', true],
    ['Clubs', true],
    ['Venues', true],
    ['Cart', false],
  ])('on the %s tab hides=%s', (route, hides) => {
    mockRoute = route;
    renderWithProviders(
      <TabScreen testID="tab">
        <RefreshScrollView testID="content" />
      </TabScreen>,
    );

    fireEvent.scroll(screen.getByTestId('content'), scrollTo(400));

    expect(hidden()).toBe(hides);
  });
});

describe('the menu and what rides on it', () => {
  it('slides away with the page, but never from under a screen reader', async () => {
    const view = renderHook(() => useBarSlide(90));
    act(() => useBottomBarStore.getState().scrolled(400, 1200));
    expect(view.result.current.hidden).toBe(true);

    screenReaderOn = true;
    const heard = renderHook(() => useBarSlide(90));
    await waitFor(() => expect(heard.result.current.hidden).toBe(false));
  });

  it('comes back when another tab opens, and takes no touch while away', () => {
    const routes = ['HomeTab', 'Clubs'].map((name) => ({ key: name, name }));
    const navigation = { emit: () => ({ defaultPrevented: false }), navigate: jest.fn() };
    const bar = (index: number) => (
      <BottomNav
        {...({ state: { index, routes }, navigation } as unknown as ComponentProps<
          typeof BottomNav
        >)}
      />
    );
    const view = renderWithProviders(bar(0));

    act(() => useBottomBarStore.getState().scrolled(400, 1200));
    expect(screen.getByTestId('tab-bar-slide').props.pointerEvents).toBe('none');

    view.rerender(bar(1));
    expect(hidden()).toBe(false);
    expect(screen.getByTestId('tab-bar-slide').props.pointerEvents).toBe('auto');
  });
});
