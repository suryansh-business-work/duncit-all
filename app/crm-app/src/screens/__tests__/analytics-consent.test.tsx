import * as SecureStore from 'expo-secure-store';
import { act, fireEvent, screen } from '@testing-library/react-native';

import { navigationRef } from '@/navigation/navigationRef';
import { AnalyticsNotice } from '@/screens/analytics/AnalyticsNotice';
import { AnalyticsCard } from '@/screens/settings/AnalyticsCard';
import {
  analyticsOn,
  needsDisclosure,
  parseAnalyticsConsent,
  useAnalyticsConsentStore,
} from '@/stores/analyticsConsent.store';
import { renderWithTheme } from '@/test-utils';

jest.mock('@/navigation/navigationRef', () => ({
  navigationRef: { isReady: jest.fn(() => true), navigate: jest.fn() },
}));

/**
 * Usage analytics in the CRM app (decided 2026-12-02): a one-time notice after
 * sign-in, acknowledged once, then on — with a switch in Settings to turn it off.
 */

const store = (SecureStore as unknown as { __store: Map<string, string> }).__store;
const KEY = 'duncit_crm_analytics_consent';
const stored = () => parseAnalyticsConsent(store.get(KEY) ?? null);

beforeEach(() => {
  store.clear();
  jest.clearAllMocks();
  useAnalyticsConsentStore.setState({ consent: null, userId: null, hydrated: false });
});

describe('the stored answer', () => {
  it('reads only a well-formed answer that names who gave it', () => {
    expect(parseAnalyticsConsent(null)).toBeNull();
    expect(parseAnalyticsConsent('{not json')).toBeNull();
    expect(parseAnalyticsConsent('{"acknowledged_at":"2026-12-02"}')).toBeNull();
    expect(parseAnalyticsConsent('{"user_id":"u1"}')).toBeNull();
    expect(parseAnalyticsConsent('{"user_id":"u1","acknowledged_at":"2026-12-02"}')).toEqual({
      user_id: 'u1',
      acknowledged_at: '2026-12-02',
      opted_out: false,
    });
  });

  it('keeps analytics off and the notice closed until the answer has been read and someone is signed in', async () => {
    const state = useAnalyticsConsentStore.getState();
    expect(needsDisclosure(state)).toBe(false);
    expect(analyticsOn(state)).toBe(false);
    await state.hydrate();
    expect(needsDisclosure(useAnalyticsConsentStore.getState())).toBe(false);
    useAnalyticsConsentStore.getState().setUser('u1');
    expect(needsDisclosure(useAnalyticsConsentStore.getState())).toBe(true);
    expect(analyticsOn(useAnalyticsConsentStore.getState())).toBe(false);
  });

  it('asks the next person who signs in on the same phone for themselves', async () => {
    store.set(
      KEY,
      JSON.stringify({
        user_id: 'u1',
        acknowledged_at: '2026-12-02T10:00:00.000Z',
        opted_out: false,
      }),
    );
    await useAnalyticsConsentStore.getState().hydrate();
    useAnalyticsConsentStore.getState().setUser('u1');
    expect(analyticsOn(useAnalyticsConsentStore.getState())).toBe(true);
    useAnalyticsConsentStore.getState().setUser('u2');
    expect(analyticsOn(useAnalyticsConsentStore.getState())).toBe(false);
    expect(needsDisclosure(useAnalyticsConsentStore.getState())).toBe(true);
    useAnalyticsConsentStore.getState().setUser(null);
    expect(needsDisclosure(useAnalyticsConsentStore.getState())).toBe(false);
  });

  it('treats an unreadable secure store as an unanswered notice', async () => {
    jest.mocked(SecureStore.getItemAsync).mockRejectedValueOnce(new Error('locked'));
    await useAnalyticsConsentStore.getState().hydrate();
    expect(useAnalyticsConsentStore.getState()).toMatchObject({ hydrated: true, consent: null });
  });

  it('records nothing for nobody: acknowledging or switching while signed out does not write', async () => {
    await useAnalyticsConsentStore.getState().acknowledge();
    await useAnalyticsConsentStore.getState().setOptedOut(true);
    expect(store.has(KEY)).toBe(false);
  });
});

describe('the one-time notice', () => {
  const signedIn = async () => {
    await useAnalyticsConsentStore.getState().hydrate();
    useAnalyticsConsentStore.getState().setUser('u1');
  };

  it('says what is collected and what never is, and turns analytics on once acknowledged', async () => {
    await signedIn();
    renderWithTheme(<AnalyticsNotice />);
    expect(await screen.findByTestId('analytics-notice')).toBeOnTheScreen();
    expect(screen.getByText(/screens you open, where you tap and scroll/)).toBeOnTheScreen();
    expect(screen.getByText(/never records what you type into fields/)).toBeOnTheScreen();
    expect(screen.getByText(/turn them off at any time in Settings/)).toBeOnTheScreen();
    await act(async () => fireEvent.press(screen.getByTestId('analytics-notice-confirm')));
    expect(stored()).toMatchObject({ user_id: 'u1', opted_out: false });
    expect(analyticsOn(useAnalyticsConsentStore.getState())).toBe(true);
    expect(screen.queryByTestId('analytics-notice')).toBeNull();
    expect(navigationRef.navigate).not.toHaveBeenCalled();
  });

  it('Open Settings acknowledges too and opens the switch', async () => {
    await signedIn();
    renderWithTheme(<AnalyticsNotice />);
    const settings = await screen.findByTestId('analytics-notice-cancel');
    await act(async () => fireEvent.press(settings));
    expect(stored()).toMatchObject({ user_id: 'u1' });
    expect(navigationRef.navigate).toHaveBeenCalledWith('Settings');
  });

  it('opens no screen when navigation is not ready yet', async () => {
    jest.mocked(navigationRef.isReady).mockReturnValueOnce(false);
    await signedIn();
    renderWithTheme(<AnalyticsNotice />);
    const settings = await screen.findByTestId('analytics-notice-cancel');
    await act(async () => fireEvent.press(settings));
    expect(navigationRef.navigate).not.toHaveBeenCalled();
  });

  it('is not shown again once acknowledged, nor while signed out', async () => {
    store.set(
      KEY,
      JSON.stringify({
        user_id: 'u1',
        acknowledged_at: '2026-12-02T10:00:00.000Z',
        opted_out: true,
      }),
    );
    await signedIn();
    renderWithTheme(<AnalyticsNotice />);
    expect(screen.queryByTestId('analytics-notice')).toBeNull();
    act(() => useAnalyticsConsentStore.getState().setUser(null));
    expect(screen.queryByTestId('analytics-notice')).toBeNull();
  });
});

describe('Settings › Privacy', () => {
  it('shows analytics on after the notice and turns them off and on again, keeping when it was acknowledged', async () => {
    store.set(
      KEY,
      JSON.stringify({
        user_id: 'u1',
        acknowledged_at: '2026-12-02T10:00:00.000Z',
        opted_out: false,
      }),
    );
    await useAnalyticsConsentStore.getState().hydrate();
    useAnalyticsConsentStore.getState().setUser('u1');
    renderWithTheme(<AnalyticsCard />);
    const toggle = await screen.findByTestId('settings-usage-analytics');
    expect(toggle).toBeChecked();
    await act(async () => fireEvent.press(toggle));
    expect(stored()).toEqual({
      user_id: 'u1',
      acknowledged_at: '2026-12-02T10:00:00.000Z',
      opted_out: true,
    });
    expect(screen.getByTestId('settings-usage-analytics')).not.toBeChecked();
    await act(async () => fireEvent.press(screen.getByTestId('settings-usage-analytics')));
    expect(stored()?.opted_out).toBe(false);
  });

  it('records the answer of someone who switches it on in Settings before seeing the notice', async () => {
    await useAnalyticsConsentStore.getState().hydrate();
    useAnalyticsConsentStore.getState().setUser('u3');
    renderWithTheme(<AnalyticsCard />);
    await act(async () => fireEvent.press(await screen.findByTestId('settings-usage-analytics')));
    expect(stored()).toMatchObject({ user_id: 'u3', opted_out: false });
  });
});
