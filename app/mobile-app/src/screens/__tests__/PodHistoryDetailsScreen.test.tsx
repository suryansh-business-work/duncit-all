import { fireEvent, screen, waitFor } from '@testing-library/react-native';
import { Linking } from 'react-native';
import { auth } from '@duncit/auth-tokens';

import { PodHistoryDetailsScreen } from '@/screens/PodHistoryDetailsScreen';
import {
  usePodBackout,
  usePodBackoutAttempts,
  usePodBackoutDeduction,
  usePodHistory,
  usePodHistoryCancelSpot,
  usePodInvoice,
  usePodRejoin,
  usePodTicket,
} from '@/hooks/usePodHistory';
import { usePolicy } from '@/hooks/usePolicies';
import { renderWithProviders } from '@/utils/test-utils';
import type { PodMembership } from '@/utils/pod-history';

jest.mock('@/hooks/usePodHistory', () => ({
  usePodHistory: jest.fn(),
  usePodBackout: jest.fn(),
  usePodBackoutAttempts: jest.fn(),
  usePodRejoin: jest.fn(),
  usePodHistoryCancelSpot: jest.fn(),
  usePodBackoutDeduction: jest.fn(),
  usePodInvoice: jest.fn(),
  usePodTicket: jest.fn(),
}));
jest.mock('@/hooks/usePolicies', () => ({ usePolicy: jest.fn() }));
jest.mock('@/hooks/useBookingFacts', () => ({
  useBookingFacts: () => ({ ticket: null, payment: null }),
}));
jest.mock('@/hooks/useProductOrders', () => ({
  useProductOrders: () => ({ orders: [], isLoading: false, error: undefined }),
}));
const mockNavigate = jest.fn();
let mockRouteParams: { membershipId: string } | undefined = { membershipId: 'm1' };
jest.mock('@react-navigation/native', () => ({
  useNavigation: () => ({ canGoBack: () => true, navigate: mockNavigate, goBack: jest.fn() }),
  useRoute: () => ({ params: mockRouteParams }),
}));

const mockedHistory = usePodHistory as jest.Mock;
const mockedBackout = usePodBackout as jest.Mock;
const mockedAttempts = usePodBackoutAttempts as jest.Mock;
const mockedRejoin = usePodRejoin as jest.Mock;
const mockedCancelSpot = usePodHistoryCancelSpot as jest.Mock;
const cancelSpot = {
  open: false,
  busy: false,
  setOpen: jest.fn(),
  confirm: jest.fn(),
  request: jest.fn(),
  cancels: null,
};
const mockedDeduction = usePodBackoutDeduction as jest.Mock;
const mockedInvoice = usePodInvoice as jest.Mock;
const mockedTicket = usePodTicket as jest.Mock;
const mockedPolicy = usePolicy as jest.Mock;

const pod = {
  id: 'pod1',
  pod_id: 'p1',
  club_slug: 'club',
  pod_title: 'Sunset Pod',
  // A pod that has not happened yet: what a booking may still be offered
  // depends on the date, so the fixture pins one rather than drifting into the
  // past as the calendar moves.
  pod_date_time: '2999-01-01T10:00:00Z',
  pod_end_date_time: null,
  pod_amount: 500,
  pod_type: 'PAID',
  no_of_spots: 4,
  pod_images_and_videos: [],
};

/** The booking's own story, in the nested shape the API returns it. */
const participation = (over: Record<string, unknown> = {}) => ({
  joined_at: '2026-06-01T10:00:00Z',
  attended: false,
  attendance_recorded: false,
  pod_cancelled_by: null,
  pod_cancelled_at: null,
  cancel_refund_status: 'NONE',
  // A refund is only reported to somebody who asked for one.
  backouts: [{ status: 'SPOT_FILLED', refund_status: 'PENDING', seats: 1, seats_before: 1 }],
  ...over,
});

const membership = (over: Record<string, unknown> = {}): PodMembership =>
  ({
    id: 'm1',
    pod_id: 'p1',
    status: 'JOINED',
    joined_at: '2026-06-01T10:00:00Z',
    backed_out_at: null,
    payment_id: 'pay1',
    refund_status: 'NONE',
    refund_payment_id: null,
    referral_token: null,
    source: 'DIRECT',
    participation: participation(),
    pod,
    ...over,
  }) as unknown as PodMembership;

const backout = jest.fn();
const rejoin = jest.fn();
const download = jest.fn();
const refetch = jest.fn();
const refetchAttempts = jest.fn();

// A backed-out membership on a future pod → the Rejoin action is visible.
const rejoinable = () =>
  membership({ status: 'BACKED_OUT', pod: { ...pod, pod_date_time: '2999-01-01T10:00:00Z' } });

function setHistory(over: Record<string, unknown> = {}) {
  mockedHistory.mockReturnValue({
    items: [membership()],
    isLoading: false,
    error: undefined,
    refetch,
    ...over,
  });
}

beforeEach(() => {
  jest.clearAllMocks();
  mockRouteParams = { membershipId: 'm1' };
  backout.mockResolvedValue(undefined);
  rejoin.mockResolvedValue(undefined);
  download.mockResolvedValue(undefined);
  refetch.mockResolvedValue(undefined);
  refetchAttempts.mockResolvedValue(undefined);
  // Attempts not answered yet — the backout control stays offered.
  mockedAttempts.mockReturnValue({ state: undefined, refetch: refetchAttempts });
  mockedDeduction.mockReturnValue(0);
  mockedBackout.mockReturnValue({ backout, busy: false });
  mockedRejoin.mockReturnValue({ rejoin, busy: false });
  mockedCancelSpot.mockReturnValue(cancelSpot);
  mockedInvoice.mockReturnValue({ download, busy: false });
  mockedTicket.mockReturnValue({ download: jest.fn().mockResolvedValue(undefined), busy: false });
  mockedPolicy.mockReturnValue({
    isLoading: false,
    data: { policyBySlug: { content: '<p>terms</p>' } },
  });
  setHistory();
});

describe('PodHistoryDetailsScreen states', () => {
  it('shows a loader, error and not-found states', () => {
    setHistory({ items: [], isLoading: true });
    const { rerender } = renderWithProviders(<PodHistoryDetailsScreen />);
    expect(screen.getByTestId('pod-history-details-loading')).toBeOnTheScreen();

    setHistory({ items: [], isLoading: false, error: new Error('bad') });
    rerender(<PodHistoryDetailsScreen />);
    expect(screen.getByTestId('pod-history-details-error')).toHaveTextContent('bad');

    setHistory({ items: [membership({ id: 'other' })] });
    rerender(<PodHistoryDetailsScreen />);
    expect(screen.getByTestId('pod-history-details-missing')).toBeOnTheScreen();
  });
});

describe('PodHistoryDetailsScreen actions', () => {
  it('navigates to pod details, support and terms; opens general terms', () => {
    const openURL = jest.spyOn(Linking, 'openURL').mockResolvedValue(undefined as never);
    renderWithProviders(<PodHistoryDetailsScreen />);

    fireEvent.press(screen.getByTestId('ph-pod-details'));
    expect(mockNavigate).toHaveBeenCalledWith('PodDetails', { clubSlug: 'club', podSlug: 'p1' });

    fireEvent.press(screen.getByTestId('ph-support'));
    expect(mockNavigate).toHaveBeenCalledWith('SupportTickets', {
      podId: 'pod1',
      podTitle: 'Sunset Pod',
    });

    fireEvent.press(screen.getByTestId('ph-backout-terms'));
    expect(mockNavigate).toHaveBeenCalledWith('Policy', { slug: 'backout-terms' });

    fireEvent.press(screen.getByTestId('ph-general-terms'));
    // No Branding terms page set → the shared default terms link.
    expect(openURL).toHaveBeenCalledWith(auth.legal.termsUrl);
  });

  it('opens the feedback form and the photos of a pod the member went to', () => {
    setHistory({
      items: [membership({ pod: { ...pod, pod_date_time: '2000-01-01T10:00:00Z' } })],
    });
    renderWithProviders(<PodHistoryDetailsScreen />);
    fireEvent.press(screen.getByTestId('ph-rate-4'));
    expect(mockNavigate).toHaveBeenCalledWith('PodFeedback', { podId: 'pod1' });
    fireEvent.press(screen.getByTestId('ph-photos'));
    expect(mockNavigate).toHaveBeenCalledWith('PodMedia', { podId: 'pod1' });
  });

  it('offers no rating or photos for a booking whose pod is gone', () => {
    setHistory({ items: [membership({ pod: null })] });
    renderWithProviders(<PodHistoryDetailsScreen />);
    expect(screen.queryByTestId('ph-rate-4')).toBeNull();
    expect(screen.queryByTestId('ph-photos')).toBeNull();
  });

  it('shows the refund status as a notice', () => {
    renderWithProviders(<PodHistoryDetailsScreen />);
    fireEvent.press(screen.getByTestId('ph-refund'));
    expect(screen.getByTestId('ph-notice')).toHaveTextContent('Refund status: Criteria pending');
  });

  it('downloads the invoice and surfaces a failure as a notice', async () => {
    download.mockResolvedValueOnce(undefined);
    renderWithProviders(<PodHistoryDetailsScreen />);
    fireEvent.press(screen.getByTestId('ph-invoice'));
    await waitFor(() => expect(download).toHaveBeenCalledWith('pay1'));

    download.mockRejectedValueOnce(new Error('no invoice'));
    fireEvent.press(screen.getByTestId('ph-invoice'));
    await waitFor(() => expect(screen.getByTestId('ph-notice')).toHaveTextContent('no invoice'));
  });

  it('confirms a backout and records the notice', async () => {
    renderWithProviders(<PodHistoryDetailsScreen />);
    fireEvent.press(screen.getByTestId('ph-backout'));
    fireEvent.press(screen.getByTestId('backout-confirm'));
    // The seat count rides along: a backout releases the seats it names.
    await waitFor(() => expect(backout).toHaveBeenCalledWith('pod1', 1));
    // A backout changes the booking AND the attempts — both are re-read.
    await waitFor(() => expect(refetchAttempts).toHaveBeenCalled());
    expect(refetch).toHaveBeenCalled();
    await waitFor(() =>
      expect(screen.getByTestId('ph-notice')).toHaveTextContent('Backout request recorded'),
    );
  });

  it('surfaces a backout failure as a notice', async () => {
    backout.mockRejectedValueOnce(new Error('cannot backout'));
    renderWithProviders(<PodHistoryDetailsScreen />);
    fireEvent.press(screen.getByTestId('ph-backout'));
    fireEvent.press(screen.getByTestId('backout-confirm'));
    await waitFor(() =>
      expect(screen.getByTestId('ph-notice')).toHaveTextContent('cannot backout'),
    );
    // A refusal is decided on server state, so the screen still re-reads it.
    await waitFor(() => expect(refetchAttempts).toHaveBeenCalled());
    expect(refetch).toHaveBeenCalled();
  });

  it('reads the attempts for the selected pod and blocks the backout once they are used up', () => {
    mockedAttempts.mockReturnValue({
      state: { backout_attempts_used: 3, backout_attempts_max: 3 },
      refetch: refetchAttempts,
    });
    renderWithProviders(<PodHistoryDetailsScreen />);
    expect(mockedAttempts).toHaveBeenCalledWith('pod1');
    fireEvent.press(screen.getByTestId('ph-backout'));
    // The dead control says why instead of opening the dialog.
    expect(screen.getByTestId('ph-notice')).toHaveTextContent(
      'You have reached the maximum number of Backout attempts allowed for this Pod.',
    );
    expect(screen.queryByTestId('backout-confirm')).toBeNull();
    expect(backout).not.toHaveBeenCalled();
  });

  it('confirms a free rejoin and records the notice', async () => {
    setHistory({ items: [rejoinable()] });
    renderWithProviders(<PodHistoryDetailsScreen />);
    fireEvent.press(screen.getByTestId('ph-rejoin'));
    fireEvent.press(screen.getByTestId('rejoin-confirm'));
    await waitFor(() => expect(rejoin).toHaveBeenCalledWith('pod1'));
    expect(refetch).toHaveBeenCalled();
    await waitFor(() =>
      expect(screen.getByTestId('ph-notice')).toHaveTextContent('Rejoined pod successfully'),
    );
  });

  it('surfaces a rejoin failure as a notice', async () => {
    rejoin.mockRejectedValueOnce(new Error('cannot rejoin'));
    setHistory({ items: [rejoinable()] });
    renderWithProviders(<PodHistoryDetailsScreen />);
    fireEvent.press(screen.getByTestId('ph-rejoin'));
    fireEvent.press(screen.getByTestId('rejoin-confirm'));
    await waitFor(() => expect(screen.getByTestId('ph-notice')).toHaveTextContent('cannot rejoin'));
  });

  // A free pod: Cancel Spot asks the hook (which owns the cancel cap), and the
  // confirm runs the cancel.
  it('wires a free pod booking to Cancel Spot for the selected pod', () => {
    // The membership state carries the free pod's spot-cancel counters too.
    const attempts = { spot_cancels_used: 1, spot_cancels_max: 2 };
    mockedAttempts.mockReturnValue({ state: attempts, refetch: refetchAttempts });
    setHistory({
      items: [
        membership({
          pod: { ...pod, pod_type: 'FREE', pod_amount: 0, pod_date_time: '2999-01-01T10:00:00Z' },
        }),
      ],
    });
    const view = renderWithProviders(<PodHistoryDetailsScreen />);
    expect(mockedCancelSpot).toHaveBeenCalledWith(
      'pod1',
      expect.any(Function),
      expect.any(Function),
      attempts,
    );
    expect(screen.queryByTestId('ph-backout')).toBeNull();
    // The press goes through the hook's request (which refuses a maxed-out pod
    // with a notice) instead of forcing the confirm open.
    fireEvent.press(screen.getByTestId('ph-cancel-spot'));
    expect(cancelSpot.request).toHaveBeenCalledTimes(1);
    expect(cancelSpot.setOpen).not.toHaveBeenCalled();

    mockedCancelSpot.mockReturnValue({ ...cancelSpot, open: true });
    view.rerender(<PodHistoryDetailsScreen />);
    fireEvent.press(screen.getByTestId('cancel-spot-confirm'));
    expect(cancelSpot.confirm).toHaveBeenCalledTimes(1);
    fireEvent.press(screen.getByTestId('cancel-spot-keep'));
    expect(cancelSpot.setOpen).toHaveBeenCalledWith(false);
  });

  it('closes the rejoin dialog via cancel', () => {
    setHistory({ items: [rejoinable()] });
    renderWithProviders(<PodHistoryDetailsScreen />);
    fireEvent.press(screen.getByTestId('ph-rejoin'));
    fireEvent.press(screen.getByTestId('rejoin-cancel'));
    expect(rejoin).not.toHaveBeenCalled();
    expect(screen.getByTestId('pod-history-details-screen')).toBeOnTheScreen();
  });

  it('navigates to terms from the backout dialog view-terms link', () => {
    renderWithProviders(<PodHistoryDetailsScreen />);
    fireEvent.press(screen.getByTestId('ph-backout'));
    fireEvent.press(screen.getByTestId('backout-view-terms'));
    expect(mockNavigate).toHaveBeenCalledWith('Policy', { slug: 'backout-terms' });
  });

  it('closes the backout dialog via cancel', () => {
    renderWithProviders(<PodHistoryDetailsScreen />);
    fireEvent.press(screen.getByTestId('ph-backout'));
    fireEvent.press(screen.getByTestId('backout-cancel'));
    expect(screen.getByTestId('pod-history-details-screen')).toBeOnTheScreen();
  });

  it('ignores a backout confirmation when the pod has no id', () => {
    setHistory({ items: [membership({ pod: { ...pod, id: undefined } })] });
    renderWithProviders(<PodHistoryDetailsScreen />);
    fireEvent.press(screen.getByTestId('ph-backout'));
    fireEvent.press(screen.getByTestId('backout-confirm'));
    expect(backout).not.toHaveBeenCalled();
  });

  it('downloads the ticket and surfaces a failure as a notice', async () => {
    const ticketDownload = jest.fn().mockResolvedValue(undefined);
    mockedTicket.mockReturnValue({ download: ticketDownload, busy: false });
    renderWithProviders(<PodHistoryDetailsScreen />);
    fireEvent.press(screen.getByTestId('ph-ticket'));
    await waitFor(() => expect(ticketDownload).toHaveBeenCalledWith('pod1'));

    ticketDownload.mockRejectedValueOnce(new Error('no ticket'));
    fireEvent.press(screen.getByTestId('ph-ticket'));
    await waitFor(() => expect(screen.getByTestId('ph-notice')).toHaveTextContent('no ticket'));
  });

  it('shows the not-found state when no membership id is in the route', () => {
    mockRouteParams = undefined;
    renderWithProviders(<PodHistoryDetailsScreen />);
    expect(screen.getByTestId('pod-history-details-missing')).toBeOnTheScreen();
  });
});
