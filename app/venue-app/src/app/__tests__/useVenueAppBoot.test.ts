import { renderHook } from '@testing-library/react-native';

import { useStudioModeStore } from '@/stores/studio-mode.store';
import { useVenueAppBoot } from '../useVenueAppBoot';

const mockCalls: string[] = [];
const mockStop = jest.fn();
let mockReady = false;
const store = (name: string, method: string) => ({
  getState: () => ({
    [method]: () => {
      mockCalls.push(name);
      return Promise.resolve();
    },
  }),
});
jest.mock('@/hooks/useUserInfoSession', () => ({
  useUserInfoSession: () => mockCalls.push('session'),
}));
jest.mock('@/services/product-analytics', () => ({
  startProductAnalytics: () => {
    mockCalls.push('analytics');
    return mockStop;
  },
}));
jest.mock('@/stores/auth.store', () => {
  const auth = (selector: (s: { ready: boolean }) => boolean) => selector({ ready: mockReady });
  auth.getState = () => ({
    bootstrap: () => {
      mockCalls.push('auth');
      return Promise.resolve();
    },
  });
  return { useAuthStore: auth };
});
jest.mock('@/stores/theme.store', () => ({ useThemeStore: store('theme', 'hydrate') }));
jest.mock('@/stores/consent.store', () => ({ useConsentStore: store('consent', 'hydrate') }));
jest.mock('@/stores/selected-venue.store', () => ({
  useSelectedVenueStore: store('venue', 'hydrate'),
}));
jest.mock('@/stores/config.store', () => ({ useConfigStore: store('config', 'load') }));

beforeEach(() => {
  mockCalls.length = 0;
  mockStop.mockClear();
});

it('reads every saved store once on launch and starts analytics', () => {
  const { rerender } = renderHook(() => useVenueAppBoot());
  rerender({});
  for (const name of ['theme', 'consent', 'venue', 'auth', 'config', 'analytics']) {
    expect(mockCalls.filter((c) => c === name)).toHaveLength(1);
  }
  expect(mockCalls).toContain('session');
});

it('always opens the venue studio, without saving it', () => {
  useStudioModeStore.setState({ mode: 'USER', hydrated: false });
  renderHook(() => useVenueAppBoot());
  expect(useStudioModeStore.getState()).toMatchObject({ mode: 'VENUE', hydrated: true });
});

it('reports whether the saved session has been read', () => {
  mockReady = false;
  expect(renderHook(() => useVenueAppBoot()).result.current).toBe(false);
  mockReady = true;
  expect(renderHook(() => useVenueAppBoot()).result.current).toBe(true);
});

it('stops analytics on unmount', () => {
  const { unmount } = renderHook(() => useVenueAppBoot());
  unmount();
  expect(mockStop).toHaveBeenCalledTimes(1);
});
