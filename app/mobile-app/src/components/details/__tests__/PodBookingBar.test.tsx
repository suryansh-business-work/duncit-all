import { fireEvent, screen } from '@testing-library/react-native';

import { PodBookingBar } from '@/components/details/PodBookingBar';
import type { PodDetail, PodMembershipState } from '@/hooks/useDetails';
import { renderWithProviders } from '@/utils/test-utils';

const pod = { id: 'p1', pod_amount: 200 } as unknown as PodDetail;
const ms = (over: Partial<NonNullable<PodMembershipState>>) =>
  ({
    is_member: false,
    can_join: true,
    can_backout: false,
    backout_in_process: false,
    can_cancel_backout: false,
    ...over,
  }) as PodMembershipState;

const renderBar = (props: Partial<Parameters<typeof PodBookingBar>[0]> = {}) =>
  renderWithProviders(
    <PodBookingBar
      pod={pod}
      isFree={false}
      isHost={false}
      membershipState={ms({})}
      seats={1}
      onSeatsChange={jest.fn()}
      onCheckout={jest.fn()}
      onBackout={jest.fn()}
      onKeepSpot={jest.fn()}
      onGoToDashboard={jest.fn()}
      {...props}
    />,
  );

describe('PodBookingBar', () => {
  it('offers checkout for a bookable paid pod', () => {
    const onCheckout = jest.fn();
    renderBar({ onCheckout });
    expect(screen.getByText('Book now')).toBeOnTheScreen();
    expect(screen.getByTestId('pod-book')).not.toBeDisabled();
    expect(screen.getByTestId('pod-book').props.onResponderRelease).toEqual(expect.any(Function));
    fireEvent.press(screen.getByTestId('pod-book'));
    expect(onCheckout).toHaveBeenCalledTimes(1);
  });

  it('labels a free pod CTA as Join', () => {
    renderBar({ isFree: true });
    expect(screen.getByText('Join')).toBeOnTheScreen();
    expect(screen.getByText('Free')).toBeOnTheScreen();
  });

  it('never calls a pod with a compulsory venue charge plainly free, and counts it for every guest', () => {
    const charged = { ...pod, mandatory_charges_total: 150 } as PodDetail;
    renderBar({ pod: charged, isFree: true, seats: 2 });
    expect(screen.queryByText('Free')).toBeNull();
    expect(screen.getByText(/₹300/)).toBeOnTheScreen();
  });

  it('disables the CTA when the pod is full', () => {
    const onCheckout = jest.fn();
    renderBar({ onCheckout, membershipState: ms({ can_join: false }) });
    expect(screen.getByText('Pod is full')).toBeOnTheScreen();
    // The CTA is announced as disabled and its native view no longer becomes a
    // touch responder, so no real tap reaches checkout. (fireEvent.press would
    // bubble up to BarCta's own composite `onPress` prop, which no real touch
    // ever reaches, so it cannot prove this.)
    const cta = screen.getByTestId('pod-book');
    expect(cta).toBeDisabled();
    expect(cta.props.onStartShouldSetResponder).toBeUndefined();
    expect(cta.props.onResponderRelease).toBeUndefined();
    expect(onCheckout).not.toHaveBeenCalled();
  });

  it('shows Pod Booked + Backout for a member, and never the pay CTA', () => {
    const onBackout = jest.fn();
    renderBar({
      onBackout,
      membershipState: ms({ is_member: true, can_join: false, can_backout: true }),
    });
    expect(screen.getByTestId('pod-booked-label')).toBeOnTheScreen();
    expect(screen.queryByTestId('pod-book')).toBeNull();
    fireEvent.press(screen.getByTestId('pod-backout'));
    expect(onBackout).toHaveBeenCalledTimes(1);
  });

  it('hides Backout and explains the exhausted attempt limit', () => {
    renderBar({ membershipState: ms({ is_member: true, can_backout: false }) });
    expect(screen.getByTestId('pod-booked-label')).toBeOnTheScreen();
    expect(screen.queryByTestId('pod-backout')).toBeNull();
    expect(screen.getByTestId('pod-backout-maxed')).toBeOnTheScreen();
  });

  it('offers Keep My Spot while a backout is in process', () => {
    const onKeepSpot = jest.fn();
    renderBar({
      onKeepSpot,
      membershipState: ms({ backout_in_process: true, can_cancel_backout: true, can_join: false }),
    });
    expect(screen.getByTestId('pod-backout-in-process')).toBeOnTheScreen();
    expect(screen.queryByTestId('pod-book')).toBeNull();
    expect(screen.queryByTestId('pod-booked-label')).toBeNull();
    fireEvent.press(screen.getByTestId('pod-keep-spot'));
    expect(onKeepSpot).toHaveBeenCalledTimes(1);
  });

  it('locks the backout once a replacement is confirmed', () => {
    renderBar({
      membershipState: ms({ backout_in_process: true, can_cancel_backout: false, can_join: false }),
    });
    expect(screen.getByTestId('pod-backout-locked')).toBeOnTheScreen();
    expect(screen.queryByTestId('pod-keep-spot')).toBeNull();
  });

  it('keeps the in-process bar even after the pod date passes', () => {
    const expiredPod = {
      id: 'p1',
      pod_amount: 200,
      pod_date_time: '2020-01-01T10:00:00Z',
    } as unknown as PodDetail;
    renderBar({
      pod: expiredPod,
      membershipState: ms({ backout_in_process: true, can_cancel_backout: true, can_join: false }),
    });
    expect(screen.getByTestId('pod-backout-in-process')).toBeOnTheScreen();
    expect(screen.queryByTestId('pod-booking-closed')).toBeNull();
  });

  it('replaces the CTA with a closed notice for a past-date pod', () => {
    const expiredPod = {
      id: 'p1',
      pod_amount: 200,
      pod_date_time: '2020-01-01T10:00:00Z',
    } as unknown as PodDetail;
    renderBar({ pod: expiredPod });
    expect(screen.getByTestId('pod-booking-closed')).toBeOnTheScreen();
    expect(screen.queryByTestId('pod-book')).toBeNull();
  });

  // Booking closes once the pod is OVER, not when it starts: a running pod keeps
  // its Book CTA (the "already ongoing" ask lives in PodDetailsOverlays).
  it('keeps the Book CTA while the pod is still running', () => {
    const runningPod = {
      id: 'p1',
      pod_amount: 200,
      pod_date_time: new Date(Date.now() - 3_600_000).toISOString(),
      pod_end_date_time: new Date(Date.now() + 3_600_000).toISOString(),
    } as unknown as PodDetail;
    const onCheckout = jest.fn();
    renderBar({ pod: runningPod, onCheckout });
    expect(screen.queryByTestId('pod-booking-closed')).toBeNull();
    fireEvent.press(screen.getByTestId('pod-book'));
    expect(onCheckout).toHaveBeenCalledTimes(1);
  });

  it('still shows a disabled "Pod is full" on a running pod with no seats left', () => {
    const runningPod = {
      id: 'p1',
      pod_amount: 200,
      pod_date_time: new Date(Date.now() - 3_600_000).toISOString(),
      pod_end_date_time: new Date(Date.now() + 3_600_000).toISOString(),
    } as unknown as PodDetail;
    const onCheckout = jest.fn();
    renderBar({ pod: runningPod, onCheckout, membershipState: ms({ can_join: false }) });
    expect(screen.getByText('Pod is full')).toBeOnTheScreen();
    const cta = screen.getByTestId('pod-book');
    expect(cta).toBeDisabled();
    expect(cta.props.onResponderRelease).toBeUndefined();
    expect(onCheckout).not.toHaveBeenCalled();
    expect(screen.queryByTestId('pod-booking-closed')).toBeNull();
  });

  it('closes booking once the pod end time has passed, even if it started recently', () => {
    const endedPod = {
      id: 'p1',
      pod_amount: 200,
      pod_date_time: new Date(Date.now() - 2 * 3_600_000).toISOString(),
      pod_end_date_time: new Date(Date.now() - 60_000).toISOString(),
    } as unknown as PodDetail;
    renderBar({ pod: endedPod });
    expect(screen.getByTestId('pod-booking-closed')).toBeOnTheScreen();
    expect(screen.queryByTestId('pod-book')).toBeNull();
    expect(
      screen.getByText('This pod has already taken place — booking is closed.'),
    ).toBeOnTheScreen();
  });

  it('still shows Pod Booked for a member even after the pod date passes', () => {
    const expiredPod = {
      id: 'p1',
      pod_amount: 200,
      pod_date_time: '2020-01-01T10:00:00Z',
    } as unknown as PodDetail;
    renderBar({
      pod: expiredPod,
      membershipState: ms({ is_member: true, can_backout: false }),
    });
    expect(screen.getByTestId('pod-booked-label')).toBeOnTheScreen();
    expect(screen.queryByTestId('pod-booking-closed')).toBeNull();
  });

  it('swaps the booking CTA for Go to Dashboard when the viewer hosts this pod', () => {
    const onGoToDashboard = jest.fn();
    const onCheckout = jest.fn();
    renderBar({ isHost: true, onGoToDashboard, onCheckout });
    expect(screen.getByText('Go to Dashboard')).toBeOnTheScreen();
    expect(screen.queryByTestId('pod-book')).toBeNull();
    fireEvent.press(screen.getByTestId('pod-go-dashboard'));
    expect(onGoToDashboard).toHaveBeenCalledTimes(1);
    expect(onCheckout).not.toHaveBeenCalled();
  });

  it('keeps Go to Dashboard for the host even on a past-date or in-process pod', () => {
    const expiredPod = {
      id: 'p1',
      pod_amount: 200,
      pod_date_time: '2020-01-01T10:00:00Z',
    } as unknown as PodDetail;
    renderBar({
      pod: expiredPod,
      isHost: true,
      membershipState: ms({ is_member: true, backout_in_process: true, can_cancel_backout: true }),
    });
    expect(screen.getByTestId('pod-go-dashboard')).toBeOnTheScreen();
    expect(screen.queryByTestId('pod-booking-closed')).toBeNull();
    expect(screen.queryByTestId('pod-backout-in-process')).toBeNull();
    expect(screen.queryByTestId('pod-booked-label')).toBeNull();
  });
  describe('free pod', () => {
    const member = ms({
      is_member: true,
      can_join: false,
      can_backout: false,
      can_cancel_spot: true,
    });

    it('offers Cancel Spot instead of Backout, with no attempts note', () => {
      const onCancelSpot = jest.fn();
      const onBackout = jest.fn();
      renderBar({ isFree: true, membershipState: member, onCancelSpot, onBackout });
      expect(screen.getByTestId('pod-booked-label')).toBeOnTheScreen();
      expect(screen.queryByTestId('pod-backout')).toBeNull();
      expect(screen.queryByTestId('pod-backout-maxed')).toBeNull();
      fireEvent.press(screen.getByTestId('pod-cancel-spot'));
      expect(onCancelSpot).toHaveBeenCalledTimes(1);
      expect(onBackout).not.toHaveBeenCalled();
    });

    it('says a checked-in spot can no longer be cancelled, never that attempts ran out', () => {
      renderBar({
        isFree: true,
        membershipState: ms({ ...member, can_cancel_spot: false }),
        onCancelSpot: jest.fn(),
      });
      expect(screen.queryByTestId('pod-cancel-spot')).toBeNull();
      expect(
        screen.getByText(
          'You have already been checked in at this pod, so your spot can no longer be cancelled.',
        ),
      ).toBeOnTheScreen();
    });

    // Pod Settings caps how often a free spot may be cancelled; the bar counts down.
    it('says how many cancellations are left while the spot can still be cancelled', () => {
      renderBar({
        isFree: true,
        membershipState: ms({ ...member, spot_cancels_used: 1, spot_cancels_max: 3 }),
        onCancelSpot: jest.fn(),
      });
      expect(screen.getByTestId('pod-cancel-spot')).toBeOnTheScreen();
      expect(screen.getByTestId('pod-backout-maxed')).toHaveTextContent(
        'You can cancel your spot on this pod 2 more times.',
      );
    });

    it('warns before the last cancellation', () => {
      renderBar({
        isFree: true,
        membershipState: ms({ ...member, spot_cancels_used: 2, spot_cancels_max: 3 }),
        onCancelSpot: jest.fn(),
      });
      expect(screen.getByTestId('pod-backout-maxed')).toHaveTextContent(
        /You can cancel your spot on this pod one more time\./,
      );
    });

    it('says the cancellations ran out once every one is used', () => {
      renderBar({
        isFree: true,
        membershipState: ms({
          ...member,
          can_cancel_spot: false,
          spot_cancels_used: 3,
          spot_cancels_max: 3,
        }),
        onCancelSpot: jest.fn(),
      });
      expect(screen.queryByTestId('pod-cancel-spot')).toBeNull();
      expect(screen.getByTestId('pod-backout-maxed')).toHaveTextContent(
        'You have cancelled your spot on this pod the maximum number of times allowed, so it can no longer be cancelled.',
      );
    });

    it('blames the check-in, not the cap, when cancellations are left but the spot is locked', () => {
      renderBar({
        isFree: true,
        membershipState: ms({
          ...member,
          can_cancel_spot: false,
          spot_cancels_used: 1,
          spot_cancels_max: 3,
        }),
        onCancelSpot: jest.fn(),
      });
      expect(screen.getByTestId('pod-backout-maxed')).toHaveTextContent(
        'You have already been checked in at this pod, so your spot can no longer be cancelled.',
      );
    });

    it('says the pod already took place once it is over, whatever the cap says', () => {
      const pastFreePod = {
        id: 'p1',
        pod_amount: 0,
        pod_date_time: '2020-01-01T10:00:00Z',
      } as unknown as PodDetail;
      renderBar({
        isFree: true,
        pod: pastFreePod,
        membershipState: ms({
          ...member,
          can_cancel_spot: false,
          spot_cancels_used: 3,
          spot_cancels_max: 3,
        }),
        onCancelSpot: jest.fn(),
      });
      expect(screen.getByTestId('pod-backout-maxed')).toHaveTextContent(
        'This pod has already taken place.',
      );
    });

    it('is back to the Join CTA once the spot was cancelled', () => {
      const onCheckout = jest.fn();
      renderBar({
        isFree: true,
        onCheckout,
        membershipState: ms({ is_member: false, can_join: true }),
      });
      expect(screen.queryByTestId('pod-cancel-spot')).toBeNull();
      fireEvent.press(screen.getByTestId('pod-book'));
      expect(onCheckout).toHaveBeenCalledTimes(1);
    });

    it('keeps Backout and no Cancel Spot for a paid member', () => {
      renderBar({
        membershipState: ms({ is_member: true, can_backout: true, can_cancel_spot: false }),
        onCancelSpot: jest.fn(),
      });
      expect(screen.getByTestId('pod-backout')).toBeOnTheScreen();
      expect(screen.queryByTestId('pod-cancel-spot')).toBeNull();
    });
  });
});
