import { fireEvent, screen, act } from '@testing-library/react-native';
import { Text } from 'tamagui';
import { autoPodCityLabel, autoPodMissingRoles } from '@duncit/utils';

import { AutoPodCard } from '@/components/auto-pods/AutoPodCard';
import { DetailLine, ModeTag } from '@/components/auto-pods/AutoPodCard/AutoPodCardParts';
import {
  AutoPodEarningsButton,
  autoPodEarningsRenderer,
} from '@/components/auto-pods/AutoPodEarningsButton';
import { AutoPodExpiryNote } from '@/components/auto-pods/AutoPodExpiryNote';
import { AutoPodTicksRow } from '@/components/auto-pods/AutoPodTicksRow';
import {
  autoPodLocation,
  autoPodTestLabels as labels,
  clubClaim,
  hostClaim,
  makeAutoPodRow,
  venueClaim,
} from '@/utils/auto-pod-fixture';
import { renderWithProviders } from '@/utils/test-utils';

let mockNow = new Date('2030-01-01T10:00:00.000Z').getTime();
jest.mock('@/hooks/useDateFormat', () => ({
  useDateFormat: () => ({ clock: { nowMs: () => mockNow } }),
}));

const formatWhen = (iso: string) => `when:${iso}`;
const formatMoney = (amount: number) => `₹${amount}`;

describe('AutoPodTicksRow', () => {
  it('shows the three enrolments in order, all pending for a fresh offer', () => {
    renderWithProviders(<AutoPodTicksRow row={makeAutoPodRow()} labels={labels} />);
    const roles = screen.getAllByTestId(/^auto-pod-tick-/).map((node) => node.props.testID);
    expect(roles).toEqual(['auto-pod-tick-venue', 'auto-pod-tick-host', 'auto-pod-tick-club']);
    expect(screen.getByTestId('auto-pod-tick-venue').props['aria-label']).toBe(
      `${labels.tick('venue')} — ${labels.tickPending}`,
    );
  });

  it('turns a tick done the moment that partner has enrolled', () => {
    renderWithProviders(
      <AutoPodTicksRow
        row={makeAutoPodRow({ venue_claim: venueClaim, club_claim: clubClaim })}
        labels={labels}
      />,
    );
    expect(screen.getByTestId('auto-pod-tick-venue').props['aria-label']).toBe(
      `${labels.tick('venue')} — ${labels.tickDone}`,
    );
    expect(screen.getByTestId('auto-pod-tick-host').props['aria-label']).toBe(
      `${labels.tick('host')} — ${labels.tickPending}`,
    );
    expect(screen.getByTestId('auto-pod-tick-club').props['aria-label']).toBe(
      `${labels.tick('club')} — ${labels.tickDone}`,
    );
  });

  it('shows only two ticks for a virtual offer, which has no venue', () => {
    renderWithProviders(
      <AutoPodTicksRow row={makeAutoPodRow({ pod_mode: 'VIRTUAL' })} labels={labels} />,
    );
    expect(screen.queryByTestId('auto-pod-tick-venue')).toBeNull();
    expect(screen.getAllByTestId(/^auto-pod-tick-/)).toHaveLength(2);
  });
});

describe('AutoPodExpiryNote', () => {
  beforeEach(() => {
    jest.useFakeTimers();
    mockNow = new Date('2030-01-01T10:00:00.000Z').getTime();
  });
  afterEach(() => jest.useRealTimers());

  it('draws nothing without a deadline', () => {
    renderWithProviders(<AutoPodExpiryNote expiresAt={null} labels={labels} />);
    expect(screen.queryByTestId('auto-pod-expiry')).toBeNull();
  });

  it('draws nothing once the deadline has passed', () => {
    renderWithProviders(<AutoPodExpiryNote expiresAt="2030-01-01T09:00:00.000Z" labels={labels} />);
    expect(screen.queryByTestId('auto-pod-expiry')).toBeNull();
  });

  it('counts down to the deadline, ticking each second off the admin clock', () => {
    renderWithProviders(<AutoPodExpiryNote expiresAt="2030-01-01T15:12:30.000Z" labels={labels} />);
    expect(screen.getByText(labels.expiresIn(5, 12, 30))).toBeOnTheScreen();
    mockNow += 1000;
    act(() => {
      jest.advanceTimersByTime(1000);
    });
    expect(screen.getByText(labels.expiresIn(5, 12, 29))).toBeOnTheScreen();
  });

  it('stops counting when it goes away, and does not start without a deadline', () => {
    const { unmount } = renderWithProviders(
      <AutoPodExpiryNote expiresAt="2030-01-01T15:12:30.000Z" labels={labels} />,
    );
    unmount();
    expect(jest.getTimerCount()).toBe(0);
    renderWithProviders(<AutoPodExpiryNote expiresAt={undefined} labels={labels} />);
    expect(jest.getTimerCount()).toBe(0);
  });
});

describe('AutoPodEarningsButton', () => {
  it('opens the calculator when pressed', () => {
    const onPress = jest.fn();
    renderWithProviders(<AutoPodEarningsButton labels={labels} onPress={onPress} testID="earn" />);
    fireEvent.press(screen.getByTestId('earn'));
    expect(onPress).toHaveBeenCalledTimes(1);
    expect(screen.getByTestId('earn').props['aria-label']).toBe(labels.viewEarningsCta);
  });

  it('draws the same control for any row, opening the calculator for that row', () => {
    const open = jest.fn();
    const render = autoPodEarningsRenderer(labels, open);
    const row = makeAutoPodRow({ id: 'ap7' });
    const dismiss = jest.fn();
    renderWithProviders(<>{render(row, dismiss)}</>);
    fireEvent.press(screen.getByTestId('auto-pod-view-earnings-ap7'));
    expect(open).toHaveBeenCalledWith(row);
    expect(dismiss).toHaveBeenCalledTimes(1);
  });
});

describe('AutoPodCardParts', () => {
  it('shows a detail line with its text', () => {
    renderWithProviders(<DetailLine icon="place" value="Court Nine" tint="#000" />);
    expect(screen.getByText('Court Nine')).toBeOnTheScreen();
  });

  it('tags a card physical or virtual', () => {
    const { unmount } = renderWithProviders(<ModeTag virtual={false} label="In person" />);
    expect(screen.getByText('In person')).toBeOnTheScreen();
    expect(screen.UNSAFE_getByProps({ name: 'place' })).toBeTruthy();
    unmount();
    renderWithProviders(<ModeTag virtual label="Online" />);
    expect(screen.getByText('Online')).toBeOnTheScreen();
    expect(screen.UNSAFE_getByProps({ name: 'videocam' })).toBeTruthy();
  });
});

describe('AutoPodCard', () => {
  const mount = (
    row = makeAutoPodRow(),
    extra: Partial<React.ComponentProps<typeof AutoPodCard>> = {},
  ) =>
    renderWithProviders(
      <AutoPodCard
        row={row}
        role="host"
        labels={labels}
        formatWhen={formatWhen}
        formatMoney={formatMoney}
        {...extra}
      />,
    );

  /** Opens the card's details sheet. */
  const details = () => fireEvent.press(screen.getByTestId('auto-pod-details-ap1'));

  it('keeps the card to the picture, place and money, and the rest behind details', () => {
    mount();
    expect(screen.getByTestId('auto-pod-card-ap1')).toBeOnTheScreen();
    expect(screen.getByText('Morning Run')).toBeOnTheScreen();
    expect(screen.getByText(labels.unpinned)).toBeOnTheScreen();
    expect(screen.queryByText('AP-1')).toBeNull();
    expect(screen.queryByTestId('auto-pod-tick-venue')).toBeNull();

    details();
    expect(screen.getByTestId('auto-pod-sheet-ap1')).toBeOnTheScreen();
    expect(screen.getByText('AP-1')).toBeOnTheScreen();
    expect(screen.getByTestId('auto-pod-tick-venue')).toBeOnTheScreen();
    expect(screen.getByText(labels.priceLabel)).toBeOnTheScreen();
    expect(screen.getByText('₹200')).toBeOnTheScreen();
    expect(screen.getByText(labels.spotsLabel)).toBeOnTheScreen();
    expect(screen.getByText('10')).toBeOnTheScreen();
    expect(screen.getByTestId('auto-pod-mode-tag')).toHaveTextContent(
      new RegExp(labels.modePhysical),
    );
  });

  it('adds the category to the number when there is one', () => {
    mount(makeAutoPodRow({ category_name: 'Running' }));
    details();
    expect(screen.getByText('AP-1 · Running')).toBeOnTheScreen();
  });

  it('shows the city the offer is pinned to, on the card and in the sheet', () => {
    mount(makeAutoPodRow({ location: autoPodLocation }));
    const pinned = labels.pinnedTo(autoPodCityLabel(autoPodLocation));
    expect(screen.getByText(pinned)).toBeOnTheScreen();
    details();
    expect(screen.getAllByText(pinned)).toHaveLength(2);
  });

  it('shows the venue and the slot window once a venue has enrolled', () => {
    mount(makeAutoPodRow({ venue_claim: venueClaim }));
    expect(screen.getByText('Court Nine')).toBeOnTheScreen();
    expect(screen.getByText(`when:${venueClaim.pod_date_time}`)).toBeOnTheScreen();
    details();
    expect(screen.getAllByText('Court Nine')).toHaveLength(2);
    expect(screen.getAllByText(`when:${venueClaim.pod_date_time}`)).toHaveLength(2);
  });

  it('shows no venue lines before a venue has enrolled', () => {
    mount();
    details();
    expect(screen.queryByText('Court Nine')).toBeNull();
  });

  it('marks a virtual offer', () => {
    mount(makeAutoPodRow({ pod_mode: 'VIRTUAL' }));
    expect(screen.getByText(labels.virtualPod)).toBeOnTheScreen();
    details();
    expect(screen.getByTestId('auto-pod-mode-tag')).toHaveTextContent(
      new RegExp(labels.modeVirtual),
    );
    expect(screen.getAllByText(labels.virtualPod)).toHaveLength(2);
  });

  it('says who will price a template that carries no price, and shows no price', () => {
    mount(makeAutoPodRow({ pod_amount: 0, no_of_spots: 0 }));
    details();
    expect(screen.getByTestId('auto-pod-priced-by-host')).toHaveTextContent(labels.pricedByHost);
    expect(screen.queryByText(labels.priceLabel)).toBeNull();
  });

  it('shows the thumbnail when the offer has an image, and none without one', () => {
    const { unmount } = mount(
      makeAutoPodRow({ pod_images_and_videos: [{ url: 'https://cdn/a.jpg', type: 'IMAGE' }] }),
    );
    expect(screen.getByTestId('pod-thumb')).toBeOnTheScreen();
    unmount();
    mount();
    expect(screen.queryByTestId('pod-thumb')).toBeNull();
    expect(screen.queryByTestId('pod-thumb-fallback')).toBeNull();
  });

  it('closes the sheet from its close control', () => {
    mount();
    details();
    fireEvent.press(screen.getByTestId('auto-pod-sheet-ap1-backdrop'));
    expect(screen.queryByTestId('auto-pod-sheet-ap1')).toBeNull();
  });

  // The button in the sheet is the card's own; it is handed `dismiss` so the
  // sheet is gone before the caller opens its own.
  it('lets a button in the sheet put the sheet away', () => {
    const onPress = jest.fn();
    mount(makeAutoPodRow(), {
      action: (dismiss) => (
        <Text
          testID="enrol"
          onPress={() => {
            dismiss();
            onPress();
          }}
        >
          enrol
        </Text>
      ),
    });
    details();
    const [, inSheet] = screen.getAllByTestId('enrol');
    fireEvent.press(inSheet!);
    expect(onPress).toHaveBeenCalledTimes(1);
    expect(screen.queryByTestId('auto-pod-sheet-ap1')).toBeNull();
  });

  it('keeps a withdraw button on the card only, and says there who it waits on', () => {
    const row = makeAutoPodRow({ venue_claim: venueClaim });
    mount(row, { mine: true, action: () => <Text testID="withdraw">withdraw</Text> });
    expect(screen.getByText(labels.waitingFor(autoPodMissingRoles(row)))).toBeOnTheScreen();
    details();
    expect(screen.getAllByTestId('withdraw')).toHaveLength(1);
  });

  it('reads the role own earnings, and says so plainly when it is not known yet', () => {
    mount(makeAutoPodRow({ expected_host_earnings: 1500 }));
    expect(screen.getByTestId('auto-pod-earnings')).toHaveTextContent(
      labels.expectedEarnings('₹1500'),
    );
  });

  it('says earnings are unknown until the viewer has worked them out', () => {
    mount();
    expect(screen.getByTestId('auto-pod-earnings')).toHaveTextContent(labels.earningsUnknown);
  });

  it('prefers the figure the viewer worked out themselves', () => {
    mount(makeAutoPodRow({ expected_host_earnings: 1500 }), { earnings: 900 });
    expect(screen.getByTestId('auto-pod-earnings')).toHaveTextContent(
      labels.expectedEarnings('₹900'),
    );
  });

  it('says who the offer is still waiting for, and nothing once everyone has enrolled', () => {
    const row = makeAutoPodRow({ venue_claim: venueClaim });
    const { unmount } = mount(row);
    details();
    expect(screen.getByText(labels.waitingFor(autoPodMissingRoles(row)))).toBeOnTheScreen();
    unmount();
    mount(
      makeAutoPodRow({ venue_claim: venueClaim, host_claim: hostClaim, club_claim: clubClaim }),
      { mine: true },
    );
    details();
    expect(screen.queryByText(/waitingFor/)).toBeNull();
  });

  it('draws the role button and the earnings control the caller gave it', () => {
    mount(makeAutoPodRow(), {
      action: () => <Text testID="the-action">act</Text>,
      earningsAction: () => <Text testID="the-earnings">earn</Text>,
    });
    expect(screen.getByTestId('the-action')).toBeOnTheScreen();
    expect(screen.getByTestId('the-earnings')).toBeOnTheScreen();
  });

  it('counts down to the release of the offer', () => {
    mockNow = new Date('2030-01-01T10:00:00.000Z').getTime();
    mount(makeAutoPodRow({ expires_at: '2030-01-01T12:00:00.000Z' }));
    expect(screen.getByTestId('auto-pod-expiry')).toBeOnTheScreen();
  });
});
