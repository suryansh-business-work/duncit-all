import { renderHook } from '@testing-library/react-native';

import { useLogout } from '@/hooks/useLogout';
import { useAuthStore } from '@/stores/auth.store';
import { useHiddenVenueOptionsStore } from '@/stores/hidden-venue-options.store';
import { useMeStore } from '@/stores/me.store';

describe('useLogout', () => {
  it('signs out and resets the cached user', async () => {
    const signOut = jest.fn().mockResolvedValue(undefined);
    const reset = jest.fn();
    useAuthStore.setState({ signOut });
    useMeStore.setState({ reset });
    // What one owner switched off must not empty the next person's menu.
    useHiddenVenueOptionsStore.setState({ data: ['food-menu'] });

    const { result } = renderHook(() => useLogout());
    await result.current();

    expect(signOut).toHaveBeenCalled();
    expect(reset).toHaveBeenCalled();
    expect(useHiddenVenueOptionsStore.getState().data).toBeUndefined();
  });
});
