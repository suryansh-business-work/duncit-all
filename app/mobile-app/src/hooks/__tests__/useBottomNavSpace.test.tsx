import { act, renderHook } from '@testing-library/react-native';

import { BOTTOM_NAV_BASE_HEIGHT, useBottomNavSpace } from '@/hooks/useBottomNavSpace';
import { useLiveBarStore } from '@/stores/live-bar.store';
import { useVenueToastStore } from '@/stores/venue-toast.store';

jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, left: 0, right: 0, bottom: 20 }),
}));

describe('useBottomNavSpace (bug 7)', () => {
  it('reserves the bar height + bottom safe-area inset + breathing gap', () => {
    expect(renderHook(() => useBottomNavSpace()).result.current).toBe(BOTTOM_NAV_BASE_HEIGHT + 36);
  });

  it('honours a custom extra gap', () => {
    expect(renderHook(() => useBottomNavSpace(0)).result.current).toBe(BOTTOM_NAV_BASE_HEIGHT + 20);
  });

  it('also clears the live bar while Home is showing one', () => {
    const { result } = renderHook(() => useBottomNavSpace(0));
    act(() => useLiveBarStore.getState().setHeight(80));
    expect(result.current).toBe(BOTTOM_NAV_BASE_HEIGHT + 100);
    act(() => useLiveBarStore.getState().setHeight(0));
    expect(result.current).toBe(BOTTOM_NAV_BASE_HEIGHT + 20);
  });

  it("also clears the venue owner's waiting-requests card", () => {
    const { result } = renderHook(() => useBottomNavSpace(0));
    act(() => useVenueToastStore.getState().setHeight(90));
    expect(result.current).toBe(BOTTOM_NAV_BASE_HEIGHT + 110);
    act(() => useVenueToastStore.getState().setHeight(0));
    expect(result.current).toBe(BOTTOM_NAV_BASE_HEIGHT + 20);
  });
});
