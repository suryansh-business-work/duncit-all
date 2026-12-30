import { renderHook } from '@testing-library/react-native';

import { consumePendingBooking, rememberPendingBooking } from '@/navigation/pendingBooking';
import {
  consumePendingVenueFeedback,
  rememberPendingVenueFeedback,
} from '@/navigation/pendingVenueFeedback';
import { useRootNavigatorEffects } from '@/navigation/RootNavigator/useRootNavigatorEffects';
import { useIntroStore } from '@/stores/intro.store';

const mockNavigate = jest.fn();
const mockReady = jest.fn(() => true);
jest.mock('@/navigation/navigationRef', () => ({
  navigationRef: {
    isReady: () => mockReady(),
    navigate: (...args: unknown[]) => mockNavigate(...args),
  },
}));
jest.mock('@/services/short-link-attribution', () => ({ reportJourneyStep: jest.fn() }));
jest.mock('@/services/secure-storage', () => ({
  getItem: jest.fn(),
  setItem: jest.fn(async () => undefined),
}));

beforeEach(() => {
  jest.clearAllMocks();
  mockReady.mockReturnValue(true);
  consumePendingBooking();
  consumePendingVenueFeedback();
});

describe('useRootNavigatorEffects — the first-visit slider', () => {
  it('is over once somebody is signed in, and untouched while nobody is', () => {
    useIntroStore.setState({ seen: false });
    const { rerender } = renderHook(
      ({ token }: { token: string | null }) => useRootNavigatorEffects(token, false),
      { initialProps: { token: null as string | null } },
    );
    expect(useIntroStore.getState().seen).toBe(false);
    rerender({ token: 'jwt' });
    expect(useIntroStore.getState().seen).toBe(true);
  });
});

describe('useRootNavigatorEffects — links that waited for sign-in', () => {
  it('opens the feedback form a review link asked for, once signed in', () => {
    rememberPendingVenueFeedback('v1');
    renderHook(() => useRootNavigatorEffects('jwt', true));
    expect(mockNavigate).toHaveBeenCalledWith('VenueFeedback', { venueId: 'v1' });
    expect(consumePendingVenueFeedback()).toBeNull();
  });

  it('keeps it parked while signed out, and opens nothing it was not asked for', () => {
    rememberPendingVenueFeedback('v1');
    const { rerender } = renderHook(
      ({ token }: { token: string | null }) => useRootNavigatorEffects(token, true),
      { initialProps: { token: null as string | null } },
    );
    expect(mockNavigate).not.toHaveBeenCalled();
    rerender({ token: 'jwt' });
    expect(mockNavigate).toHaveBeenCalledTimes(1);
    expect(mockNavigate).toHaveBeenCalledWith('VenueFeedback', { venueId: 'v1' });
  });

  it('replays a parked booking alongside, without a feedback form', () => {
    rememberPendingBooking('bk-1');
    renderHook(() => useRootNavigatorEffects('jwt', true));
    expect(mockNavigate).toHaveBeenCalledWith('Booking', { bookingId: 'bk-1' });
    expect(mockNavigate).not.toHaveBeenCalledWith('VenueFeedback', expect.anything());
  });
});
