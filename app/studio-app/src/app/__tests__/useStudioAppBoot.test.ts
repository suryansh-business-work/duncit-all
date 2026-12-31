import { renderHook } from '@testing-library/react-native';

import { useStudioModeStore } from '@/stores/studio-mode.store';
import { STUDIO_VARIANTS, type StudioVariant } from '@/studio/variant/studioVariants';
import { useStudioAppBoot } from '../useStudioAppBoot';

const mockCalls: string[] = [];
const mockStop = jest.fn();
let mockStudio: StudioVariant = STUDIO_VARIANTS.venue;
jest.mock('@studio/variant/currentStudio', () => ({ currentStudio: () => mockStudio }));
let mockReady = false;
let mockIntroSeen: boolean | null = false;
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
jest.mock('@/stores/intro.store', () => {
  const intro = (selector: (s: { seen: boolean | null }) => boolean) =>
    selector({ seen: mockIntroSeen });
  intro.getState = () => ({
    hydrate: () => {
      mockCalls.push('intro');
      return Promise.resolve();
    },
  });
  return { useIntroStore: intro };
});
jest.mock('@/stores/config.store', () => ({ useConfigStore: store('config', 'load') }));

beforeEach(() => {
  mockStudio = STUDIO_VARIANTS.venue;
  mockCalls.length = 0;
  mockStop.mockClear();
});

it('reads every saved store once on launch and starts analytics', () => {
  const { rerender } = renderHook(() => useStudioAppBoot());
  rerender({});
  for (const name of ['theme', 'consent', 'venue', 'auth', 'config', 'intro', 'analytics']) {
    expect(mockCalls.filter((c) => c === name)).toHaveLength(1);
  }
  expect(mockCalls).toContain('session');
});

it.each([
  ['host', 'HOST'],
  ['club', 'CLUB'],
  ['brand', 'ECOMM'],
] as const)('opens the %s app in its own studio', (id, mode) => {
  mockStudio = STUDIO_VARIANTS[id];
  useStudioModeStore.setState({ mode: 'USER', hydrated: false });
  renderHook(() => useStudioAppBoot());
  expect(useStudioModeStore.getState()).toMatchObject({ mode, hydrated: true });
});

it('opens Gig Jobs as a member, in no studio', () => {
  mockStudio = STUDIO_VARIANTS.gig;
  useStudioModeStore.setState({ mode: 'VENUE', hydrated: false });
  renderHook(() => useStudioAppBoot());
  expect(useStudioModeStore.getState()).toMatchObject({ mode: 'USER', hydrated: true });
});

it('always opens the venue studio, without saving it', () => {
  useStudioModeStore.setState({ mode: 'USER', hydrated: false });
  renderHook(() => useStudioAppBoot());
  expect(useStudioModeStore.getState()).toMatchObject({ mode: 'VENUE', hydrated: true });
});

it('reports whether the saved session has been read', () => {
  mockReady = false;
  expect(renderHook(() => useStudioAppBoot()).result.current).toBe(false);
  mockReady = true;
  expect(renderHook(() => useStudioAppBoot()).result.current).toBe(true);
  // Whether Getting started was seen decides the first screen, so it is waited for too.
  mockIntroSeen = null;
  expect(renderHook(() => useStudioAppBoot()).result.current).toBe(false);
  mockIntroSeen = false;
});

it('stops analytics on unmount', () => {
  const { unmount } = renderHook(() => useStudioAppBoot());
  unmount();
  expect(mockStop).toHaveBeenCalledTimes(1);
});
