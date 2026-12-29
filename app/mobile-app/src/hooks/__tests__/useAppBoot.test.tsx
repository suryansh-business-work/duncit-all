import { act, renderHook } from '@testing-library/react-native';

import { useAppBoot } from '@/hooks/useAppBoot';
import { useAppVersionStore } from '@/stores/app-version.store';
import { useAuthStore } from '@/stores/auth.store';
import { useCartStore } from '@/stores/cart.store';
import { useConfigStore } from '@/stores/config.store';
import { useConsentStore } from '@/stores/consent.store';
import { useIntroStore } from '@/stores/intro.store';
import { useStudioModeStore } from '@/stores/studio-mode.store';
import { useThemeStore } from '@/stores/theme.store';

const reads = {
  theme: jest.fn(),
  studioMode: jest.fn(),
  cart: jest.fn(),
  consent: jest.fn(),
  intro: jest.fn(),
  auth: jest.fn(),
  config: jest.fn(),
  version: jest.fn(),
};

beforeEach(() => {
  jest.clearAllMocks();
  // Storage that will not answer must not stop the launch.
  reads.cart.mockRejectedValue(new Error('no storage'));
  reads.consent.mockRejectedValue(new Error('no storage'));
  reads.intro.mockRejectedValue(new Error('no storage'));
  useThemeStore.setState({ hydrate: reads.theme });
  useStudioModeStore.setState({ hydrate: reads.studioMode });
  useCartStore.setState({ hydrate: reads.cart });
  useConsentStore.setState({ hydrate: reads.consent });
  useIntroStore.setState({ hydrate: reads.intro, seen: null });
  useAuthStore.setState({ bootstrap: reads.auth, ready: false });
  useConfigStore.setState({ load: reads.config });
  useAppVersionStore.setState({ fetch: reads.version });
});

describe('useAppBoot', () => {
  it('reads everything once as the app launches', async () => {
    renderHook(() => useAppBoot());
    await act(async () => undefined);

    for (const read of Object.values(reads)) expect(read).toHaveBeenCalledTimes(1);
  });

  it('is booted only once both the session and the intro flag have been read', () => {
    const { result } = renderHook(() => useAppBoot());
    expect(result.current).toBe(false);

    act(() => useAuthStore.setState({ ready: true }));
    expect(result.current).toBe(false);

    act(() => useIntroStore.setState({ seen: false }));
    expect(result.current).toBe(true);
  });
});
