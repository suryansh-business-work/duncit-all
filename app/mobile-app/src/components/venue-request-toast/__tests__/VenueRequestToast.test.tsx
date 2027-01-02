import { AccessibilityInfo, AppState, StyleSheet } from 'react-native';
import { act, fireEvent, screen } from '@testing-library/react-native';
import { dock, spacing } from '@duncit/auth-tokens';
import {
  VENUE_REQUESTS_MIN_GAP_MS,
  VENUE_REQUESTS_POLL_MS,
  venueRequestsChanged,
} from '@duncit/utils';

import { VenueRequestToast } from '@/components/venue-request-toast';
import { openVenueRequest } from '@/components/venue-request-toast/openVenueRequest';
import { VenueRequestsWaitingListDocument } from '@/graphql/venue-request-toast';
import { BOTTOM_NAV_BASE_HEIGHT } from '@/hooks/useBottomNavSpace';
import { useSelectedVenueStore } from '@/stores/selected-venue.store';
import { useVenueToastStore } from '@/stores/venue-toast.store';
import { renderWithProviders } from '@/utils/test-utils';

const mockRequest = jest.fn();
const mockWarn = jest.fn();
const mockNavigate = jest.fn();
const mockDispatch = jest.fn();
const mockSelect = jest.fn();
let mockReady = true;
let mockRoute = 'HomeTab';
let mockRootRoute = 'Home';
let mockRoles: string[] | undefined = ['VENUE_OWNER'];
let mockReduceMotion = false;
const mockListeners: (() => void)[] = [];

jest.mock('@/services/graphql.client', () => ({
  graphqlRequest: (...args: unknown[]) => mockRequest(...args),
}));
jest.mock('@duncit/logs', () => ({
  logs: {
    mobileApp: {
      warn: (...args: unknown[]) => mockWarn(...args),
      error: jest.fn(),
      info: jest.fn(),
      debug: jest.fn(),
    },
  },
}));
jest.mock('@/navigation/navigationRef', () => ({
  navigationRef: {
    isReady: () => mockReady,
    getRootState: () => ({ index: 0, routes: [{ name: mockRootRoute }] }),
    getCurrentRoute: () => ({ name: mockRoute }),
    addListener: (_event: string, listener: () => void) => {
      mockListeners.push(listener);
      return () => mockListeners.splice(mockListeners.indexOf(listener), 1);
    },
    navigate: (...args: unknown[]) => mockNavigate(...args),
    dispatch: (action: unknown) => mockDispatch(action),
  },
}));
jest.mock('@/hooks/useMe', () => ({
  useMe: () => ({ data: mockRoles ? { me: { roles: mockRoles } } : undefined }),
}));
jest.mock('@/hooks/useReduceMotion', () => ({ useReduceMotion: () => mockReduceMotion }));
jest.mock('@/hooks/useDateFormat', () => ({
  useDateFormat: () => ({ formatDateTime: () => '5 Jan, 6 PM' }),
}));

const announce = jest.spyOn(AccessibilityInfo, 'announceForAccessibility');
const appState = jest.spyOn(AppState, 'addEventListener');

const row = (slot_id: string, over: object = {}) => ({
  slot_id,
  venue_id: `venue-${slot_id}`,
  venue_name: `Venue ${slot_id}`,
  pod_id: `pod-${slot_id}`,
  pod_title: `Pod ${slot_id}`,
  start_at: '2027-01-05T12:30:00.000Z',
  offer: { status: 'SENT' },
  auto_cancel_in_seconds: 7200,
  ...over,
});
const answer = (...rows: object[]) => mockRequest.mockResolvedValue({ venueSlotRequests: rows });
const flush = (ms = 0) => act(async () => jest.advanceTimersByTimeAsync(ms));
const mount = async () => {
  const view = renderWithProviders(<VenueRequestToast />);
  await flush();
  return view;
};
const goTo = (route: string, root = 'Home') =>
  act(() => {
    mockRoute = route;
    mockRootRoute = root;
    mockListeners.forEach((listener) => listener());
  });
const card = () => screen.queryByTestId('venue-request-toast');
const press = (testID: string) => fireEvent.press(screen.getByTestId(testID));
const bottomOf = () => {
  let node = screen.getByTestId('venue-request-toast').parent;
  while (node) {
    const style = StyleSheet.flatten(node.props.style) as { bottom?: number } | undefined;
    if (style?.bottom !== undefined) return style.bottom;
    node = node.parent;
  }
  return undefined;
};

beforeEach(() => {
  jest.useFakeTimers();
  mockRequest.mockReset();
  mockWarn.mockReset();
  mockNavigate.mockReset();
  mockDispatch.mockReset();
  mockSelect.mockReset();
  announce.mockClear();
  appState.mockClear();
  mockReady = true;
  mockRoute = 'HomeTab';
  mockRootRoute = 'Home';
  mockRoles = ['VENUE_OWNER'];
  mockReduceMotion = false;
  useSelectedVenueStore.setState({ select: mockSelect });
});
afterEach(() => jest.useRealTimers());

describe('VenueRequestToast', () => {
  it('reads nothing for someone who owns no venue, signed in or not', async () => {
    mockRoles = ['USER'];
    await mount();
    mockRoles = undefined;
    await mount();
    const sent = mockRequest.mock.calls.map(([document]) => document);
    expect(sent).not.toContain(VenueRequestsWaitingListDocument);
    expect(card()).toBeNull();
  });

  it.each(['VenueSlotRequests', 'VenueEventRequests'])('stays off %s', async (route) => {
    mockRoute = route;
    await mount();
    expect(mockRequest).not.toHaveBeenCalled();
  });

  it('shows one request over the tabs with its countdown, announces it and opens its chat', async () => {
    answer(row('a'));
    const view = await mount();
    expect(screen.getByText('A new booking request has come')).toBeOnTheScreen();
    expect(screen.getByText('Venue a · Pod a')).toBeOnTheScreen();
    expect(screen.getByText('Auto-cancels when the time ends')).toBeOnTheScreen();
    expect(screen.getByText('2:00:00')).toBeOnTheScreen();
    expect(announce).toHaveBeenCalledWith('A new booking request has come');
    expect(bottomOf()).toBe(34 + BOTTOM_NAV_BASE_HEIGHT + spacing.sm);
    fireEvent(screen.getByTestId('venue-request-toast-view'), 'layout', {
      nativeEvent: { layout: { height: 80 } },
    });
    expect(useVenueToastStore.getState().height).toBe(80 + 4 + spacing.sm);

    press('venue-request-toast-view');
    expect(mockNavigate).toHaveBeenCalledWith('VenueChat', { podId: 'pod-a' });
    view.unmount();
    expect(useVenueToastStore.getState().height).toBe(0);
  });

  it('sits at the foot of a pushed screen, without a tab bar under it', async () => {
    mockReduceMotion = true;
    answer(row('a'));
    await mount();
    goTo('VenueChat', 'VenueChat');
    await flush();
    expect(bottomOf()).toBe(34 + dock.gap + spacing.sm);
  });

  it('lists several with a timer each, urgent ones marked apart, and folds on a pick', async () => {
    answer(
      row('a'),
      row('b', { auto_cancel_in_seconds: 90 }),
      row('n', { auto_cancel_in_seconds: null }),
    );
    await mount();
    expect(screen.getByText('3 new booking requests')).toBeOnTheScreen();
    expect(screen.getByText('Venue b, Venue a, Venue n')).toBeOnTheScreen();
    press('venue-request-toast-view');
    const times = screen.getAllByTestId('venue-request-countdown');
    expect(times.map((t) => t.props.children)).toEqual(['0:01:30', '2:00:00', '0:01:30']);
    await flush(1000);
    expect(screen.getAllByText('0:01:29')).toHaveLength(2);
    press('venue-request-toast-view');
    expect(screen.queryByTestId('venue-request-a')).toBeNull();
    press('venue-request-toast-view');
    press('venue-request-a');
    expect(mockNavigate).toHaveBeenCalledWith('VenueChat', { podId: 'pod-a' });
    expect(screen.queryByTestId('venue-request-a')).toBeNull();
  });

  it('shows no countdown for a request with no deadline', async () => {
    answer(row('n', { auto_cancel_in_seconds: null }), row('m', { auto_cancel_in_seconds: null }));
    await mount();
    press('venue-request-toast-view');
    expect(screen.queryByTestId('venue-request-countdown')).toBeNull();
  });

  it('drops the count once answered and re-reads on return, logging a failure', async () => {
    answer(row('a'), row('b'));
    await mount();
    answer(row('b'));
    await act(async () => {
      venueRequestsChanged();
      await jest.advanceTimersByTimeAsync(0);
    });
    expect(screen.getByText('A new booking request has come')).toBeOnTheScreen();

    await flush(VENUE_REQUESTS_MIN_GAP_MS);
    mockRequest.mockRejectedValue(new Error('offline'));
    const onChange = (state: string) =>
      appState.mock.calls.forEach(([, listener]) => (listener as (next: string) => void)(state));
    const calls = mockRequest.mock.calls.length;
    await act(async () => onChange('background'));
    expect(mockRequest).toHaveBeenCalledTimes(calls);
    await act(async () => onChange('active'));
    await flush();
    expect(mockRequest).toHaveBeenCalledTimes(calls + 1);
    expect(mockWarn).toHaveBeenCalledWith('venueRequestToast', 'load', {
      error: expect.any(Error),
    });
  });

  it('re-reads on its interval only while the app is in front', async () => {
    const original = Object.getOwnPropertyDescriptor(AppState, 'currentState');
    const setState = (value: string) =>
      Object.defineProperty(AppState, 'currentState', { value, configurable: true });
    setState('background');
    answer(row('a'));
    await mount();
    const calls = mockRequest.mock.calls.length;
    await flush(VENUE_REQUESTS_POLL_MS);
    expect(mockRequest).toHaveBeenCalledTimes(calls);

    setState('active');
    await flush(VENUE_REQUESTS_POLL_MS);
    expect(mockRequest).toHaveBeenCalledTimes(calls + 1);
    if (original) Object.defineProperty(AppState, 'currentState', original);
  });

  it('still shows a request when the navigator has no current screen yet', async () => {
    mockRoute = undefined as unknown as string;
    answer(row('a'));
    await mount();
    expect(screen.getByText('A new booking request has come')).toBeOnTheScreen();
  });

  it('waits for the navigator before naming the screen', async () => {
    mockReady = false;
    answer(row('a'));
    await mount();
    expect(bottomOf()).toBe(34 + dock.gap + spacing.sm);
  });
});

describe('openVenueRequest', () => {
  const request = { ...row('a'), cancels_at: null };

  it('does nothing before the navigator is ready', () => {
    mockReady = false;
    openVenueRequest(request);
    expect(mockNavigate).not.toHaveBeenCalled();
  });

  it('replaces an open venue chat so it starts fresh on the other request', () => {
    mockRoute = 'VenueChat';
    openVenueRequest(request);
    expect(mockDispatch).toHaveBeenCalledWith(
      expect.objectContaining({
        type: 'REPLACE',
        payload: { name: 'VenueChat', params: { podId: 'pod-a' } },
      }),
    );
  });

  it('opens the requests screen on its venue for a request from before offers', () => {
    openVenueRequest({ ...request, offer: null });
    expect(mockSelect).toHaveBeenCalledWith('venue-a');
    expect(mockNavigate).toHaveBeenCalledWith('VenueSlotRequests');
  });
});
