import type { ReactNode } from 'react';
import { Animated, Linking, StyleSheet } from 'react-native';
import { act, fireEvent, screen } from '@testing-library/react-native';
import { spacing } from '@duncit/auth-tokens';

import { LiveRolesDock } from '@/components/live-roles';
import {
  LiveTicketDocument,
  LiveTicketStatusDocument,
  MyLiveRolesDocument,
} from '@/graphql/live-roles';
import { useBottomBarStore } from '@/stores/bottom-bar.store';
import { useLiveBarStore } from '@/stores/live-bar.store';
import { useVenueToastStore } from '@/stores/venue-toast.store';
import type { LivePod, MyLiveRoles } from '@/utils/live-roles';
import { renderWithProviders } from '@/utils/test-utils';

const pod = (id: string, over: Partial<LivePod> = {}): LivePod => ({
  pod_id: id,
  title: `Pod ${id}`,
  venue_name: 'Blue Tokai',
  space_name: 'Rooftop',
  starts_at: '2020-01-02T12:00:00.000Z',
  guest_count: 12,
  attended_count: 3,
  guest_names: [],
  host: null,
  venue: null,
  club_admin: null,
  ...over,
});

const roles = (over: Partial<Record<keyof MyLiveRoles, LivePod[]>> = {}): MyLiveRoles =>
  ({ hosting: [], venue: [], club_admin: [], attending: [], ...over }) as MyLiveRoles;

const ticket = (over: Record<string, unknown> = {}) => ({
  id: 't1',
  membership_id: 'm1',
  ticket_code: 'DNC-42',
  qr_token_image: 'data:image/png;base64,QR1',
  status: 'VALID',
  venue_address: '12 MG Road, Lucknow',
  ...over,
});

const mockRequest = jest.fn();
const mockNavigate = jest.fn();
let mockFocused = true;
let mockReduceMotion = false;
let mockTicketsOpen = true;

jest.mock('@/services/graphql.client', () => ({
  graphqlRequest: (...args: unknown[]) => mockRequest(...args),
}));
jest.mock('@react-navigation/native', () => ({
  useNavigation: () => ({ navigate: mockNavigate }),
  useIsFocused: () => mockFocused,
  createNavigationContainerRef: () => ({ getCurrentRoute: () => undefined }),
}));
jest.mock('@/hooks/useFeatureFlag', () => ({ useFeatureFlag: () => mockTicketsOpen }));
jest.mock('@/hooks/useReduceMotion', () => ({ useReduceMotion: () => mockReduceMotion }));
jest.mock('@/hooks/useDateFormat', () => ({
  useDateFormat: () => ({ formatTime: () => '6:00 PM' }),
}));
// The scanner has its own tests; here only what the bar hands it matters.
jest.mock('@/components/host-manage/ticket-scan', () => {
  const { Text, View } = jest.requireActual('react-native');
  return {
    TicketScanDialog: (props: {
      pod: { id: string; pod_title: string };
      details: ReactNode;
      onClose: () => void;
      onScanned: () => void;
      onOpenProfile: (id: string) => void;
    }) => (
      <View testID="scanner">
        <Text testID="scanner-pod">{`${props.pod.id}:${props.pod.pod_title}`}</Text>
        {props.details}
        <Text testID="scanner-close" onPress={props.onClose}>
          close
        </Text>
        <Text testID="scanner-scanned" onPress={props.onScanned}>
          scanned
        </Text>
        <Text testID="scanner-profile" onPress={() => props.onOpenProfile('u9')}>
          profile
        </Text>
      </View>
    ),
  };
});

let live = roles();
let myTicket: ReturnType<typeof ticket> | null = ticket();
const openURL = jest.spyOn(Linking, 'openURL').mockResolvedValue(true);

const liveReads = () => mockRequest.mock.calls.filter(([d]) => d === MyLiveRolesDocument).length;

const show = async (navShown = true) => {
  const view = renderWithProviders(<LiveRolesDock navShown={navShown} />);
  await act(async () => {});
  return view;
};
const press = async (testID: string) => {
  await act(async () => {
    fireEvent.press(screen.getByTestId(testID));
  });
};
const layout = (height: number) =>
  fireEvent(screen.getByTestId('live-bar'), 'layout', { nativeEvent: { layout: { height } } });

beforeEach(() => {
  mockRequest.mockReset();
  mockRequest.mockImplementation(async (document: unknown) => {
    if (document === MyLiveRolesDocument) return { myLiveRoles: live };
    if (document === LiveTicketDocument || document === LiveTicketStatusDocument) {
      return { myEventTicketForPod: myTicket };
    }
    return {};
  });
  mockNavigate.mockReset();
  openURL.mockClear();
  mockFocused = true;
  mockReduceMotion = false;
  mockTicketsOpen = true;
  live = roles();
  myTicket = ticket();
  useBottomBarStore.getState().show();
});

describe('the bar', () => {
  it('draws nothing and takes no room when nothing is live', async () => {
    await show();
    expect(screen.queryByTestId('live-bar')).toBeNull();
    expect(useLiveBarStore.getState().height).toBe(0);
  });

  it('stays away, without an error, on a server that does not know the query', async () => {
    mockRequest.mockRejectedValue(new Error('Cannot query field "myLiveRoles" on type "Query".'));
    await show();
    expect(screen.queryByTestId('live-bar')).toBeNull();
    expect(screen.queryByRole('alert')).toBeNull();
    expect(useLiveBarStore.getState().height).toBe(0);
  });

  it('asks for nothing while Home is not the screen being looked at', async () => {
    mockFocused = false;
    live = roles({ hosting: [pod('a')] });
    await show();
    expect(liveReads()).toBe(0);
    expect(screen.queryByTestId('live-bar')).toBeNull();
  });

  it('shows one role as a single card with no dots, and reserves its height', async () => {
    live = roles({ hosting: [pod('a')] });
    const view = await show();
    expect(screen.getByTestId('live-bar').props['aria-label']).toBe('Live now');
    expect(screen.getByText("You're hosting")).toBeOnTheScreen();
    expect(screen.getByText('Take attendance · 3 of 12 in')).toBeOnTheScreen();
    expect(screen.getByTestId('live-card-host').props['aria-label']).toBe(
      "You're hosting, Pod a, Take attendance · 3 of 12 in",
    );
    // The fade behind the bar is never in the way of a tap.
    expect(screen.getByTestId('live-fade').props.pointerEvents).toBe('none');
    expect(screen.queryByTestId('live-thumb')).toBeNull();
    expect(screen.queryByTestId('live-dots')).toBeNull();
    expect(screen.queryByTestId('live-carousel')).toBeNull();
    act(() => layout(72));
    expect(useLiveBarStore.getState().height).toBe(72 + spacing.sm);
    view.unmount();
    expect(useLiveBarStore.getState().height).toBe(0);
  });

  it("draws the pod's own picture where it has one", async () => {
    live = roles({ hosting: [pod('a', { image_url: 'https://img.example.com/a.jpg' })] });
    await show();
    expect(screen.getByTestId('live-thumb')).toBeOnTheScreen();
  });

  it('shrinks while the page is scrolled down and keeps the full height reserved', async () => {
    live = roles({ hosting: [pod('a')] });
    await show();
    act(() => layout(72));
    act(() => useBottomBarStore.setState({ hidden: true }));
    expect(screen.queryByText("You're hosting")).toBeNull();
    expect(screen.queryByText('Take attendance · 3 of 12 in')).toBeNull();
    expect(screen.getByText('Pod a')).toBeOnTheScreen();
    expect(screen.getByTestId('live-bar').props.onLayout).toBeUndefined();
    expect(useLiveBarStore.getState().height).toBe(72 + spacing.sm);
  });

  it("stands above the venue owner's waiting-requests card", async () => {
    live = roles({ hosting: [pod('a')] });
    await show();
    const bottom = () => StyleSheet.flatten(screen.getByTestId('live-bar').props.style).bottom;
    const before = bottom() as number;
    act(() => useVenueToastStore.getState().setHeight(90));
    expect(bottom()).toBe(before + 90);
    act(() => useVenueToastStore.getState().setHeight(0));
  });

  it('does not shrink on a page with no bottom menu', async () => {
    live = roles({ hosting: [pod('a')] });
    await show(false);
    act(() => useBottomBarStore.setState({ hidden: true }));
    expect(screen.getByText("You're hosting")).toBeOnTheScreen();
  });

  it('swipes between roles, marking the card being read', async () => {
    live = roles({ hosting: [pod('a')], venue: [pod('b'), pod('c')], attending: [pod('d')] });
    await show();
    expect(screen.getByTestId('live-carousel')).toBeOnTheScreen();
    expect(screen.getByText('2 events running')).toBeOnTheScreen();
    expect(screen.getByText('Blue Tokai · 24 guests')).toBeOnTheScreen();
    expect(screen.getByText('Open')).toBeOnTheScreen();
    const dots = () => screen.getByTestId('live-dots', { includeHiddenElements: true }).children;
    const activeAt = () =>
      dots().findIndex((dot) => typeof dot !== 'string' && dot.props.testID === 'live-dot-active');
    expect(activeAt()).toBe(0);
    const interval = screen.getByTestId('live-carousel').props.snapToInterval;
    fireEvent.scroll(screen.getByTestId('live-carousel'), {
      nativeEvent: { contentOffset: { x: interval * 5 } },
    });
    expect(activeAt()).toBe(2);
    act(() => useBottomBarStore.setState({ hidden: true }));
    expect(screen.queryByTestId('live-dots', { includeHiddenElements: true })).toBeNull();
    // Small, the button keeps its word.
    expect(screen.getByText('Open')).toBeOnTheScreen();
  });

  it('breathes the live dot only when the device has not asked for less motion', async () => {
    const loop = jest.spyOn(Animated, 'loop');
    live = roles({ hosting: [pod('a')] });
    mockReduceMotion = true;
    const view = await show();
    expect(loop).not.toHaveBeenCalled();
    view.unmount();
    mockReduceMotion = false;
    await show();
    expect(loop).toHaveBeenCalled();
    loop.mockRestore();
  });
});

describe('the host card', () => {
  const admin = { name: 'Meera', phone: '+91 9000000001' };

  it('opens the scanner at once with the count, the club admin and support', async () => {
    live = roles({ hosting: [pod('a', { club_admin: admin })] });
    await show();
    await press('live-card-host');
    expect(screen.getByTestId('scanner-pod')).toHaveTextContent('a:Pod a');
    expect(screen.getByTestId('live-host-present')).toHaveTextContent('3 of 12 present');
    await press('live-club-admin-call');
    expect(openURL).toHaveBeenCalledWith('tel:+91 9000000001');
    await press('live-support');
    expect(mockNavigate).toHaveBeenCalledWith('SupportTickets', {
      podId: 'a',
      podTitle: 'Pod a',
    });
    expect(screen.queryByTestId('scanner')).toBeNull();
  });

  it('names everyone booked under the scanner, the first four before being asked', async () => {
    live = roles({ hosting: [pod('a', { guest_names: ['Ana', 'Ben', 'Cy', 'Dee', 'Eli'] })] });
    await show();
    await press('live-card-host');
    expect(screen.getByTestId('live-guest-names')).not.toHaveTextContent('Eli');
    await press('live-guests-more');
    expect(screen.getByTestId('live-guest-names')).toHaveTextContent('Ana, Ben, Cy, Dee, Eli');
    expect(screen.queryByTestId('live-guests-more')).toBeNull();
  });

  it('re-reads the counts after a scan and on closing', async () => {
    live = roles({ hosting: [pod('a')] });
    await show();
    await press('live-card-host');
    live = roles({ hosting: [pod('a', { attended_count: 4 })] });
    await press('scanner-scanned');
    expect(screen.getByTestId('live-host-present')).toHaveTextContent('4 of 12 present');
    const before = liveReads();
    await press('scanner-close');
    expect(screen.queryByTestId('scanner')).toBeNull();
    expect(liveReads()).toBe(before + 1);
  });

  it('lists two hosted pods first, then scans the picked one; a profile closes it', async () => {
    live = roles({ hosting: [pod('a'), pod('b', { space_name: 'Garden' })] });
    await show();
    await press('live-card-host');
    expect(screen.queryByTestId('scanner')).toBeNull();
    expect(screen.getByText('2 events running now')).toBeOnTheScreen();
    expect(screen.getByText('Garden')).toBeOnTheScreen();
    expect(screen.getAllByText('3 of 12 arrived')).toHaveLength(2);
    await press('live-event-b');
    expect(screen.getByTestId('scanner-pod')).toHaveTextContent('b:Pod b');
    await press('scanner-profile');
    expect(mockNavigate).toHaveBeenCalledWith('PublicProfile', { userId: 'u9' });
    expect(screen.queryByTestId('scanner')).toBeNull();
  });

  it('does not swap in another pod when the one being scanned ends', async () => {
    live = roles({ hosting: [pod('a'), pod('b')] });
    await show();
    await press('live-card-host');
    await press('live-event-a');
    live = roles({ hosting: [pod('b')] });
    await press('scanner-scanned');
    expect(screen.queryByTestId('scanner')).toBeNull();
    expect(screen.getByTestId('live-event-list')).toBeOnTheScreen();
    expect(screen.queryByText('1 events running now')).toBeNull();
    await press('live-back');
    expect(screen.queryByTestId('live-page')).toBeNull();
  });
});

describe('the venue and club admin cards', () => {
  const host = { name: 'Ravi', phone: '9000000002' };
  const admin = { name: 'Meera', phone: null };

  it('lists the venue pods, then shows one with its people and guests', async () => {
    live = roles({
      venue: [
        pod('a', {
          host,
          club_admin: admin,
          guest_names: ['Asha', 'Asha'],
          ends_at: '2020-01-02T14:00:00.000Z',
        }),
        pod('b', { guest_names: undefined }),
      ],
    });
    await show();
    await press('live-card-venue');
    expect(screen.getByTestId('live-event-list')).toBeOnTheScreen();
    expect(screen.getByText('2 events running now')).toBeOnTheScreen();
    expect(screen.getByText('Rooftop · Ravi')).toBeOnTheScreen();
    await press('live-event-a');
    expect(screen.getByText('Rooftop · ends 6:00 PM')).toBeOnTheScreen();
    expect(screen.getByTestId('live-guest-count')).toHaveTextContent('12');
    expect(screen.getByTestId('live-arrived')).toHaveTextContent('guests · 3 arrived');
    expect(screen.getByTestId('live-guest-names')).toHaveTextContent('Asha, Asha');
    expect(screen.queryByTestId('live-guests-more')).toBeNull();
    expect(screen.getByText('Meera')).toBeOnTheScreen();
    // No number on file, no Call button.
    expect(screen.queryByTestId('live-club-admin-call')).toBeNull();
    expect(screen.queryByTestId('live-venue')).toBeNull();
    await press('live-host-call');
    expect(openURL).toHaveBeenCalledWith('tel:9000000002');
    await press('live-back');
    expect(screen.getByTestId('live-event-list')).toBeOnTheScreen();
    await press('live-event-b');
    expect(screen.getByText('No one has booked yet.')).toBeOnTheScreen();
    expect(screen.getByText('Rooftop · 6:00 PM')).toBeOnTheScreen();
    expect(screen.queryByTestId('live-host')).toBeNull();
    await press('live-support');
    expect(mockNavigate).toHaveBeenCalledWith('SupportTickets', {
      podId: 'b',
      podTitle: 'Pod b',
    });
    expect(screen.queryByTestId('live-page')).toBeNull();
  });

  it('names the first four guests, then all of them when asked', async () => {
    live = roles({ venue: [pod('a', { guest_names: ['Ana', 'Ben', 'Cy', 'Dee', 'Eli', 'Fay'] })] });
    await show();
    await press('live-card-venue');
    expect(screen.getByTestId('live-guest-names')).toHaveTextContent('Ana, Ben, Cy, Dee');
    expect(screen.getByText('+ 2 more')).toBeOnTheScreen();
    await press('live-guests-more');
    expect(screen.getByTestId('live-guest-names')).toHaveTextContent('Ana, Ben, Cy, Dee, Eli, Fay');
    expect(screen.queryByTestId('live-guests-more')).toBeNull();
  });

  it('gives the club admin the host, the venue and everyone booked', async () => {
    live = roles({
      club_admin: [
        pod('a', {
          host,
          venue: { name: 'Blue Tokai desk', phone: '9000000003' },
          guest_names: ['Ana', 'Ben', 'Cy', 'Dee', 'Eli'],
        }),
      ],
    });
    await show();
    await press('live-card-clubAdmin');
    expect(screen.getByTestId('live-venue')).toBeOnTheScreen();
    expect(screen.getByTestId('live-host')).toBeOnTheScreen();
    expect(screen.queryByTestId('live-guests')).toBeNull();
    expect(screen.getByTestId('live-guest-names')).toHaveTextContent('Ana, Ben, Cy, Dee');
    await press('live-guests-more');
    expect(screen.getByTestId('live-guest-names')).toHaveTextContent('Ana, Ben, Cy, Dee, Eli');
    expect(screen.getByTestId('live-guest-count')).toHaveTextContent('of 12 guests arrived');
    expect(screen.getByTestId('live-progress-fill', { includeHiddenElements: true })).toHaveStyle({
      width: '25%',
    });
    await press('live-venue-call');
    expect(openURL).toHaveBeenCalledWith('tel:9000000003');
    await press('live-back');
    expect(screen.queryByTestId('live-page')).toBeNull();
  });

  it('heads the club admin list with their clubs, naming the venue where a pod has no space', async () => {
    live = roles({ club_admin: [pod('a', { space_name: null }), pod('b')] });
    await show();
    await press('live-card-clubAdmin');
    expect(screen.getByText('Your clubs')).toBeOnTheScreen();
    expect(screen.getByTestId('live-event-a')).toHaveTextContent('Blue Tokai', { exact: false });
    await press('live-event-a');
    expect(screen.getByText('Blue Tokai · 6:00 PM')).toBeOnTheScreen();
  });

  it('heads a venue list by the role when no pod names its venue', async () => {
    const nowhere = { venue_name: null };
    live = roles({ venue: [pod('a', nowhere), pod('b', nowhere)] });
    await show();
    await press('live-card-venue');
    // Once on the card behind the page, once as the page's own heading.
    expect(screen.getByTestId('live-page')).toHaveTextContent('Live at your venue', {
      exact: false,
    });
  });

  it('draws an empty line for a pod nobody has booked', async () => {
    live = roles({ club_admin: [pod('a', { guest_count: 0, attended_count: 0 })] });
    await show();
    await press('live-card-clubAdmin');
    expect(screen.getByTestId('live-progress-fill', { includeHiddenElements: true })).toHaveStyle({
      width: '0%',
    });
  });
});

describe('the ticket card', () => {
  beforeEach(() => {
    live = roles({ attending: [pod('a')] });
  });

  const open = async () => {
    await show();
    await press('live-card-ticket');
  };

  it('shows the QR, the way there, help, the booking and who sees the name', async () => {
    live = roles({ attending: [pod('a', { host: { name: 'Ravi', phone: null } })] });
    await open();
    expect(screen.getByText('6:00 PM · Rooftop · Blue Tokai · Host: Ravi')).toBeOnTheScreen();
    expect(mockRequest).toHaveBeenCalledWith(LiveTicketDocument, { podId: 'a' }, { auth: true });
    // The server's picture of the token, named for a screen reader.
    expect(screen.getByLabelText('Ticket QR code DNC-42').props.source).toEqual({
      uri: 'data:image/png;base64,QR1',
    });
    expect(screen.getByTestId('live-name-note')).toHaveTextContent(
      'The host and venue can see your name for this pod.',
    );
    await press('live-directions');
    expect(openURL).toHaveBeenCalledWith(
      `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent('Blue Tokai, 12 MG Road, Lucknow')}`,
    );
    await press('live-history');
    expect(mockNavigate).toHaveBeenCalledWith('PodHistoryDetails', { membershipId: 'm1' });
  });

  it('asks for help with the pod attached', async () => {
    await open();
    expect(screen.getByText('Need help?')).toBeOnTheScreen();
    await press('live-support');
    expect(mockNavigate).toHaveBeenCalledWith('SupportTickets', {
      podId: 'a',
      podTitle: 'Pod a',
    });
  });

  it('drops the help button while ticket creation is switched off', async () => {
    mockTicketsOpen = false;
    await open();
    expect(screen.queryByTestId('live-support')).toBeNull();
    expect(screen.getByTestId('live-history')).toBeOnTheScreen();
  });

  it('turns to checked in once the door has scanned it, then stops asking', async () => {
    jest.useFakeTimers();
    await open();
    const ticketReads = () =>
      mockRequest.mock.calls.filter(([d]) => d === LiveTicketStatusDocument).length;
    myTicket = ticket({ status: 'CHECKED_IN' });
    await act(async () => {
      jest.advanceTimersByTime(5_000);
    });
    expect(screen.getByTestId('live-ticket-checked-in')).toBeOnTheScreen();
    expect(screen.queryByTestId('live-ticket-qr')).toBeNull();
    const reads = ticketReads();
    await act(async () => {
      jest.advanceTimersByTime(30_000);
    });
    expect(ticketReads()).toBe(reads);
    jest.useRealTimers();
  });

  it('keeps the QR on screen when a later read fails', async () => {
    jest.useFakeTimers();
    await open();
    mockRequest.mockRejectedValue(new Error('offline'));
    await act(async () => {
      jest.advanceTimersByTime(5_000);
    });
    expect(screen.getByTestId('live-ticket-qr')).toBeOnTheScreen();
    jest.useRealTimers();
  });

  it('keeps the QR when a status read finds no ticket, and reads the picture only once', async () => {
    jest.useFakeTimers();
    await open();
    myTicket = null;
    await act(async () => {
      jest.advanceTimersByTime(5_000);
    });
    expect(screen.getByTestId('live-ticket-qr')).toBeOnTheScreen();
    expect(mockRequest.mock.calls.filter(([d]) => d === LiveTicketDocument)).toHaveLength(1);
    jest.useRealTimers();
  });

  it('offers a retry when the ticket could not be read', async () => {
    await show();
    mockRequest.mockRejectedValue(new Error('offline'));
    await press('live-card-ticket');
    expect(screen.getByTestId('live-ticket-failed')).toBeOnTheScreen();
    mockRequest.mockResolvedValue({ myEventTicketForPod: ticket() });
    await press('live-ticket-retry');
    expect(screen.getByTestId('live-ticket-qr')).toBeOnTheScreen();
  });

  it('says so when there is no ticket, hides directions for an online pod, and opens the list', async () => {
    live = roles({ attending: [pod('a', { venue_name: null, space_name: null })] });
    myTicket = null;
    await open();
    expect(screen.getByTestId('live-ticket-none')).toBeOnTheScreen();
    expect(screen.queryByTestId('live-directions')).toBeNull();
    await press('live-history');
    expect(mockNavigate).toHaveBeenCalledWith('PodHistory');
  });

  it('lists two tickets without counts before showing the picked one', async () => {
    live = roles({ attending: [pod('a'), pod('b')] });
    await open();
    expect(screen.queryByText('3 of 12 arrived')).toBeNull();
    await press('live-event-b');
    expect(mockRequest).toHaveBeenCalledWith(LiveTicketDocument, { podId: 'b' }, { auth: true });
  });
});
