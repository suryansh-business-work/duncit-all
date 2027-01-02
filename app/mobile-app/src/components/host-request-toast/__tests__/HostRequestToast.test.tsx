import { AccessibilityInfo } from 'react-native';
import { act, fireEvent, screen, within } from '@testing-library/react-native';
import {
  STUDIO_OPTIONS_ENTRY,
  type HostVenueRequestUpdate,
  type QuickResubmit,
} from '@duncit/utils';

import { VenueRequestToast } from '@/components/venue-request-toast';
import { TOAST_NOTICE_MS } from '@/components/venue-request-toast/ToastNotice';
import {
  HostRerequestCheckDocument,
  HostVenueRequestUpdatesDocument,
} from '@/graphql/host-request-toast';
import { VenueChatResubmitPodDocument } from '@/graphql/venue-chat';
import { RejectVenueCounterOfferDocument } from '@/graphql/venue-offer';
import { useVenueToastStore } from '@/stores/venue-toast.store';
import { renderWithProviders } from '@/utils/test-utils';

const mockRequest = jest.fn();
const mockWarn = jest.fn();
const mockNavigate = jest.fn();
const mockListeners: (() => void)[] = [];
let mockRoute = 'HomeTab';
let mockRoles: string[] | undefined = ['HOST'];
let mockOffer: object | null = null;
let mockFailed = false;
let mockNotice: { tone: 'success' | 'warning'; text: string } | null = null;
let mockAnswered: () => void = () => undefined;
let mockDialog: { offerPrefill?: unknown; quick: QuickResubmit } | null = null;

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
    isReady: () => true,
    getRootState: () => ({ index: 0, routes: [{ name: 'Home' }] }),
    getCurrentRoute: () => ({ name: mockRoute }),
    addListener: (_event: string, listener: () => void) => {
      mockListeners.push(listener);
      return () => mockListeners.splice(mockListeners.indexOf(listener), 1);
    },
    navigate: (...args: unknown[]) => mockNavigate(...args),
    dispatch: jest.fn(),
  },
}));
jest.mock('@/hooks/useMe', () => ({
  useMe: () => ({ data: mockRoles ? { me: { roles: mockRoles } } : undefined }),
}));
jest.mock('@/hooks/useReduceMotion', () => ({ useReduceMotion: () => true }));
jest.mock('@/hooks/useDateFormat', () => ({
  useDateFormat: () => ({ formatDateTime: () => '5 Jan, 6 PM', formatTime: () => '8 PM' }),
}));
jest.mock('@/hooks/usePodVenueOffer', () => ({
  usePodVenueOffer: (_podId: string, onAnswered: () => void) => {
    mockAnswered = onAnswered;
    return { offer: mockOffer, failed: mockFailed, host: { notice: mockNotice } };
  },
}));
jest.mock('@/components/venue-offer/HostOfferActions', () => {
  const { Text } = jest.requireActual('react-native');
  return {
    HostOfferActions: () => (
      <Text testID="answer-counter" onPress={() => mockAnswered()}>
        answer
      </Text>
    ),
  };
});
jest.mock('@/components/host-manage/HostPodsSection/VenueRequestReach', () => {
  const { View } = jest.requireActual('react-native');
  return {
    VenueRequestReach: ({ podId }: { podId: string }) => <View testID={`reach-${podId}`} />,
  };
});
jest.mock('@/components/host-manage/PodResubmitDialog', () => {
  const { Text, View } = jest.requireActual('react-native');
  return {
    PodResubmitDialog: (props: {
      pod: { pod_title: string } | null;
      offerPrefill?: unknown;
      quick: QuickResubmit;
      onClose: () => void;
      onSaved: () => void;
    }) => {
      mockDialog = props;
      return (
        <View testID="quick-dialog">
          <Text testID="quick-pod">{props.pod?.pod_title ?? ''}</Text>
          <Text testID="quick-hint">{props.quick.hint}</Text>
          <Text testID="quick-close" onPress={props.onClose}>
            close
          </Text>
          <Text testID="quick-save" onPress={props.onSaved}>
            save
          </Text>
        </View>
      );
    },
  };
});

const announce = jest.spyOn(AccessibilityInfo, 'announceForAccessibility');

const update = (over: Partial<HostVenueRequestUpdate> = {}): HostVenueRequestUpdate => ({
  kind: 'REJECTED',
  pod_id: 'pod-1',
  pod_title: 'Rooftop Jam',
  pod_type: 'PAID',
  no_of_spots: 20,
  venue_id: 'venue-1',
  venue_name: 'Sky Deck',
  start_at: '2027-01-05T12:30:00.000Z',
  end_at: '2027-01-05T14:30:00.000Z',
  reason: null,
  happened_at: '2027-01-02T00:00:00.000Z',
  auto_cancel_in_seconds: null,
  terms: null,
  ...over,
});
const countered = (over: Partial<HostVenueRequestUpdate> = {}) =>
  update({ kind: 'COUNTERED', auto_cancel_in_seconds: 7200, ...over });
const waiting = {
  slot_id: 's1',
  venue_id: 'v9',
  venue_name: 'My Hall',
  pod_id: 'pod-9',
  pod_title: 'Their Pod',
  start_at: '2027-01-05T12:30:00.000Z',
};
const pod = { id: 'pod-1', pod_title: 'Rooftop Jam' };
const NEXT = { venue_id: 'venue-2', venue_offer: { rate: 500 } };

let updates: HostVenueRequestUpdate[] = [];
let readPod: () => Promise<unknown>;
let quote: { ok: boolean; message: string | null };

const route = () =>
  mockRequest.mockImplementation((doc: unknown) => {
    if (doc === HostVenueRequestUpdatesDocument)
      return Promise.resolve({ hostVenueRequestUpdates: updates });
    if (doc === VenueChatResubmitPodDocument) return readPod();
    if (doc === HostRerequestCheckDocument) return Promise.resolve({ venueOfferQuote: quote });
    if (doc === RejectVenueCounterOfferDocument)
      return Promise.resolve({ rejectVenueCounterOffer: true });
    return Promise.resolve({ venueSlotRequests: [waiting] });
  });
const callsFor = (doc: unknown) => mockRequest.mock.calls.filter(([sent]) => sent === doc);
const flush = (ms = 0) => act(async () => jest.advanceTimersByTimeAsync(ms));
const mount = async () => {
  const view = renderWithProviders(<VenueRequestToast venue={false} />);
  await flush();
  return view;
};
const press = async (testID: string) => {
  fireEvent.press(screen.getByTestId(testID));
  await flush();
};
const goTo = async (name: string) => {
  act(() => {
    mockRoute = name;
    mockListeners.forEach((listener) => listener());
  });
  await flush();
};
const card = () => screen.queryByTestId('host-request-toast');
const sheet = () => screen.queryByTestId('host-request-sheet');
const openSheet = () => press('host-request-toast-view');
const pick = async () => {
  await openSheet();
  await press('host-request-choose-venue');
};

beforeEach(() => {
  jest.useFakeTimers();
  jest.clearAllMocks();
  mockRoute = 'HomeTab';
  mockRoles = ['HOST'];
  mockOffer = null;
  mockFailed = false;
  mockNotice = null;
  mockDialog = null;
  updates = [update()];
  readPod = () => Promise.resolve({ pod });
  quote = { ok: true, message: null };
  useVenueToastStore.setState({ notice: null, height: 0 });
  route();
});
afterEach(() => jest.useRealTimers());

describe('HostRequestToast card', () => {
  it.each([
    ['a member who does not host', ['USER'], 'HomeTab'],
    ['nobody signed in', undefined, 'HomeTab'],
    ['a screen that is not home', ['HOST'], 'ExploreTab'],
  ])('reads nothing for %s', async (_name, roles, name) => {
    mockRoles = roles;
    mockRoute = name;
    await mount();
    expect(callsFor(HostVenueRequestUpdatesDocument)).toHaveLength(0);
    expect(card()).toBeNull();
  });

  it.each([STUDIO_OPTIONS_ENTRY.HOST.route, 'HostDashboard'])('shows on %s too', async (name) => {
    mockRoute = name;
    await mount();
    expect(card()).toBeOnTheScreen();
  });

  it('shows and says nothing while there is nothing to hear', async () => {
    updates = [];
    await mount();
    expect(card()).toBeNull();
    expect(announce).not.toHaveBeenCalled();
  });

  it.each([
    [
      'COUNTERED',
      'The venue sent a counter offer',
      'Reply before the time ends',
      'Reply or change venue',
    ],
    [
      'REJECTED',
      'The venue rejected your request',
      'Pick another venue and send it again',
      'Choose another venue',
    ],
    [
      'EXPIRED',
      'Request auto-cancelled: time ran out',
      'No reply came in time. Send it again',
      'Choose another venue',
    ],
  ] as const)(
    'words a %s update for what happened and announces it',
    async (kind, title, caption, action) => {
      updates = [update({ kind })];
      await mount();
      expect(screen.getByText(title)).toBeOnTheScreen();
      expect(screen.getByText(caption)).toBeOnTheScreen();
      expect(screen.getByText(action)).toBeOnTheScreen();
      expect(screen.getByText('Sky Deck · Rooftop Jam')).toBeOnTheScreen();
      expect(announce).toHaveBeenCalledWith(title);
    },
  );

  it('logs a failed read under its own name', async () => {
    mockRequest.mockRejectedValue(new Error('offline'));
    await mount();
    expect(mockWarn).toHaveBeenCalledWith('hostRequestToast', 'load', { error: expect.any(Error) });
  });

  it('counts several, lists each with what happened and opens the one picked', async () => {
    updates = [
      countered(),
      update({ pod_id: 'pod-2', pod_title: 'Chess night', venue_name: 'Cafe Nine' }),
    ];
    await mount();
    expect(screen.getByText('2 updates on your venue requests')).toBeOnTheScreen();
    await openSheet();
    expect(screen.getByText('Counter offer · Rooftop Jam · 5 Jan, 6 PM')).toBeOnTheScreen();
    expect(screen.getByLabelText('Open Chess night at Cafe Nine')).toBeOnTheScreen();
    await press('venue-request-pod-2');
    expect(screen.getByText('Cafe Nine · Chess night')).toBeOnTheScreen();
  });

  it('stands with the venue owner’s own card, and bars keep clear of both', async () => {
    mockRoles = ['HOST', 'VENUE_OWNER'];
    const view = renderWithProviders(<VenueRequestToast />);
    await flush();
    const layout = { nativeEvent: { layout: { height: 80 } } };
    fireEvent(screen.getByTestId('host-request-toast-view'), 'layout', layout);
    const one = useVenueToastStore.getState().height;
    fireEvent(screen.getByTestId('venue-request-toast-view'), 'layout', layout);
    expect(useVenueToastStore.getState().height).toBe(one * 2);
    view.unmount();
    expect(useVenueToastStore.getState().height).toBe(0);
  });

  it('is left out where a studio app does not want it', async () => {
    renderWithProviders(<VenueRequestToast host={false} />);
    await flush();
    expect(card()).toBeNull();
    expect(callsFor(HostVenueRequestUpdatesDocument)).toHaveLength(0);
  });
});

describe('the sheet', () => {
  it('shows a rejection with its reason, the other actions and the way to the request screen', async () => {
    updates = [update({ reason: 'Closed that day' })];
    await mount();
    await openSheet();

    expect(screen.getByText('Reason: Closed that day')).toBeOnTheScreen();
    expect(screen.getByText('5 Jan, 6 PM – 8 PM')).toBeOnTheScreen();
    expect(screen.getByTestId('reach-pod-1')).toBeOnTheScreen();
    expect(screen.queryByTestId('venue-request-countdown')).toBeNull();
    await press('host-request-open-page');
    expect(mockNavigate).toHaveBeenCalledWith('PodPending', { podId: 'pod-1' });
  });

  it.each([
    ['EXPIRED', 'No reply came in time. Send it again'],
    ['REJECTED', 'Pick another venue and send it again'],
  ] as const)('says what a %s request without a reason means', async (kind, words) => {
    updates = [update({ kind })];
    await mount();
    await openSheet();
    expect(within(screen.getByTestId('host-request-reason')).getByText(words)).toBeOnTheScreen();
  });

  it('closes on its close button, and is put away for good when the host leaves home', async () => {
    await mount();
    await openSheet();
    await press('host-request-sheet-close');
    expect(sheet()).toBeNull();

    await openSheet();
    await goTo('ExploreTab');
    expect(sheet()).toBeNull();
    await goTo('HomeTab');
    expect(card()).toBeOnTheScreen();
    expect(sheet()).toBeNull();
  });

  it('shows the counter with its price and note, says what the answer came to and closes', async () => {
    const priced = { venue_payout: 100, total: 13_000 };
    const least = { venue_payout: 50, total: 3900 };
    mockOffer = {
      model: 'PER_GUEST',
      rate: 500,
      quote: priced,
      quote_min: least,
      counter: {
        model: 'PER_GUEST',
        rate: 650,
        note: 'Weekend rate',
        quote: priced,
        quote_min: least,
      },
    };
    mockNotice = { tone: 'success', text: 'Accepted — your pod is live.' };
    updates = [countered()];
    await mount();
    await openSheet();

    expect(screen.getByTestId('host-counter-summary')).toBeOnTheScreen();
    expect(screen.getByText('You pay ₹3,900 – ₹13,000')).toBeOnTheScreen();
    expect(screen.getByText('Weekend rate')).toBeOnTheScreen();
    expect(screen.queryByTestId('host-request-reason')).toBeNull();
    expect(useVenueToastStore.getState().notice).toEqual(mockNotice);
    await press('answer-counter');
    expect(sheet()).toBeNull();

    // The word over the cards leaves on its own.
    expect(screen.getByTestId('toast-notice')).toBeOnTheScreen();
    expect(announce).toHaveBeenCalledWith('Accepted — your pod is live.');
    await flush(TOAST_NOTICE_MS);
    expect(screen.queryByTestId('toast-notice')).toBeNull();
  });

  it('quotes no amount for a free arrangement and no line for a missing note', async () => {
    mockOffer = { model: 'FREE', rate: 0, note: '', quote: { venue_payout: 0, total: 0 } };
    updates = [countered()];
    await mount();
    await openSheet();
    expect(screen.getByTestId('host-counter-summary')).toBeOnTheScreen();
    expect(screen.queryByText(/You pay/)).toBeNull();
  });

  it('shows nothing for the counter until it is read, and says so if it cannot be', async () => {
    updates = [countered()];
    await mount();
    await openSheet();
    expect(screen.queryByTestId('host-counter-summary')).toBeNull();
    expect(screen.queryByText('Could not load this request. Try again.')).toBeNull();

    mockFailed = true;
    await press('host-request-sheet-close');
    await openSheet();
    expect(screen.getByText('Could not load this request. Try again.')).toBeOnTheScreen();
  });
});

describe('choosing a different venue', () => {
  it('opens the fast form filled from the last request, and reports what was sent', async () => {
    const terms = {
      model: 'PER_GUEST',
      rate: 500,
      pets: false,
      offerings: ['Projector'],
      note: '',
      space_label: '',
    };
    updates = [update({ terms })];
    await mount();
    await pick();

    expect(screen.getByTestId('quick-pod')).toHaveTextContent('Rooftop Jam');
    expect(screen.getByTestId('quick-hint')).toHaveTextContent(
      'Your last offer is filled in. Pick a venue and a time.',
    );
    expect(mockDialog?.offerPrefill).toMatchObject({
      rate: 500,
      start_at: '2027-01-05T12:30:00.000Z',
    });
    expect(mockDialog?.quick).toMatchObject({
      title: 'Send to another venue',
      cta: 'Send request',
      moreLabel: 'More options',
      excludeVenueId: 'venue-1',
      keepWindow: { start: '2027-01-05T12:30:00.000Z', end: '2027-01-05T14:30:00.000Z' },
    });
    // A request that already ended holds nothing to give up first.
    await act(async () => mockDialog?.quick.beforeSend?.(NEXT));
    expect(callsFor(RejectVenueCounterOfferDocument)).toHaveLength(0);

    await press('quick-save');
    expect(screen.queryByTestId('quick-dialog')).toBeNull();
    expect(sheet()).toBeNull();
    expect(screen.getByText('Request sent to the venue')).toBeOnTheScreen();
    // A tap puts the word away.
    await press('toast-notice');
    expect(screen.queryByTestId('toast-notice')).toBeNull();
  });

  it('offers the same venue again after it only ran out of time, and closes on cancel', async () => {
    updates = [update({ kind: 'EXPIRED' })];
    await mount();
    await pick();
    expect(mockDialog?.quick.excludeVenueId).toBeUndefined();
    await press('quick-close');
    expect(screen.queryByTestId('quick-dialog')).toBeNull();
    expect(sheet()).toBeOnTheScreen();
  });

  it.each([
    [
      'there is no pod',
      () => Promise.resolve({ pod: null }),
      'Could not load this request. Try again.',
    ],
    ['the read is refused', () => Promise.reject(new Error('Forbidden')), 'Forbidden'],
  ])('says so and closes when %s', async (_name, result, words) => {
    readPod = result;
    await mount();
    await pick();
    expect(screen.queryByTestId('quick-dialog')).toBeNull();
    expect(screen.getByText(words)).toBeOnTheScreen();
  });

  it('ignores a pod read that lands after the form is gone', async () => {
    const settle: { resolve?: (value: unknown) => void; reject?: (error: Error) => void } = {};
    readPod = () =>
      new Promise((resolve, reject) => {
        settle.resolve = resolve;
        settle.reject = reject;
      });
    await mount();
    await pick();
    await press('quick-close');
    await act(async () => settle.resolve?.({ pod }));
    await press('host-request-choose-venue');
    await press('quick-close');
    await act(async () => settle.reject?.(new Error('late')));

    expect(useVenueToastStore.getState().notice).toBeNull();
    expect(mockWarn).not.toHaveBeenCalled();
  });

  it('declines the open counter once, after the new venue says it can take the request', async () => {
    updates = [countered()];
    await mount();
    await pick();
    expect(screen.getByTestId('quick-hint')).toHaveTextContent(
      'Sending this declines the counter offer from Sky Deck.',
    );

    await act(async () => mockDialog?.quick.beforeSend?.(NEXT));

    expect(callsFor(HostRerequestCheckDocument)[0][1]).toEqual({
      venue_id: 'venue-2',
      offer: NEXT.venue_offer,
    });
    expect(callsFor(RejectVenueCounterOfferDocument)[0][1]).toEqual({
      pod_id: 'pod-1',
      reason: null,
      round: null,
    });
    expect(screen.getByTestId('quick-hint')).toHaveTextContent(
      'The counter offer is declined, but your new request has not gone out. Fix the problem below and send again.',
    );
    // A retry after a failed send declines nothing again.
    await act(async () => mockDialog?.quick.beforeSend?.(NEXT));
    expect(callsFor(RejectVenueCounterOfferDocument)).toHaveLength(1);
  });

  it.each([
    ['its own reason', 'Too few guests for this venue', 'Too few guests for this venue'],
    ['a standard line', null, 'This venue cannot take the request. Pick another time or venue.'],
  ])('keeps the counter when the new venue refuses, giving %s', async (_name, message, shown) => {
    quote = { ok: false, message };
    updates = [countered()];
    await mount();
    await pick();

    await expect(mockDialog?.quick.beforeSend?.(NEXT)).rejects.toThrow(shown);
    expect(callsFor(RejectVenueCounterOfferDocument)).toHaveLength(0);
  });
});

describe('a rejected external venue', () => {
  beforeEach(() => {
    updates = [
      update({ own_venue: true, venue_id: '', venue_name: 'Chai Courtyard', reason: 'No photos' }),
    ];
  });

  it('says Duncit did not approve it and leads to the fix', async () => {
    await mount();
    expect(screen.getByText('Fix the venue or pick another, then resend')).toBeOnTheScreen();
    expect(screen.getByText('Fix and resend')).toBeOnTheScreen();
    await openSheet();
    expect(screen.getByText(/No photos/)).toBeOnTheScreen();
    expect(screen.queryByTestId('reach-pod-1')).toBeNull();
    expect(screen.queryByTestId('host-request-open-page')).toBeNull();
    await press('own-venue-fix');
    expect(mockNavigate).toHaveBeenCalled();
  });

  it('offers a Duncit venue in the same sheet', async () => {
    await mount();
    await openSheet();
    await press('own-venue-use-duncit');
    expect(screen.getByTestId('quick-pod')).toHaveTextContent('Rooftop Jam');
    expect(screen.getByTestId('quick-hint')).toHaveTextContent(
      'Pick a Duncit venue, a time and your price.',
    );
    await press('quick-save');
    expect(sheet()).toBeNull();
  });
});
