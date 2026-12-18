import { Linking } from 'react-native';
import { fireEvent, screen } from '@testing-library/react-native';

import { renderWithProviders } from '@/utils/test-utils';

import type { CountingStatus } from '../pipeline/countingStatus';
import { CountingView } from '../screens/CountingView';
import { STATUS_COPY } from '../screens/statusCopy';
import { DOOR, TABLES } from '../__fixtures__/camera';
import { sessionOf, type Session } from '../__fixtures__/session';

const mockSession = jest.fn();
const mockCamera = jest.fn();
jest.mock('../session/useCountingSession', () => ({
  useCountingSession: (...args: unknown[]) => mockSession(...args),
}));
jest.mock('react-native-vision-camera', () => ({
  Camera: (props: unknown) => {
    mockCamera(props);
    return null;
  },
}));

const onStop = jest.fn();
function show(session: Session, camera = DOOR) {
  mockSession.mockReturnValue(session);
  renderWithProviders(
    <CountingView camera={camera} token="device-session-token" onStop={onStop} />,
  );
}

beforeEach(() => {
  mockSession.mockReset();
  mockCamera.mockReset();
  onStop.mockReset();
});

describe('CountingView', () => {
  it('shows the state, the live picture, the big door counts and one Stop button', () => {
    const session = sessionOf();
    show(session);
    expect(screen.getByTestId('venue-smart-runtime-status')).toHaveTextContent('Counting');
    expect(screen.getByLabelText('Live camera view. Only counts leave this phone.')).toBeTruthy();
    expect(mockCamera).toHaveBeenLastCalledWith(
      expect.objectContaining({
        isActive: true,
        device: 'back',
        resizeMode: 'contain',
        mirrorMode: 'off',
      }),
    );
    expect(screen.getByTestId('venue-smart-runtime-in')).toHaveTextContent('3');
    expect(screen.getByTestId('venue-smart-runtime-out')).toHaveTextContent('1');
    expect(screen.getByTestId('venue-smart-runtime-inside')).toHaveTextContent('2');
    expect(screen.getByLabelText('Came in: 3')).toBeTruthy();
    expect(screen.getByText('Since counting started on this phone')).toBeTruthy();
    expect(screen.queryByTestId('venue-smart-runtime-retry')).toBeNull();

    fireEvent.press(screen.getByTestId('venue-smart-runtime-stop'));
    expect(onStop).toHaveBeenCalled();
    fireEvent.press(screen.getByTestId('venue-smart-runtime-switch'));
    expect(session.switchCamera).toHaveBeenCalled();
  });

  it('draws the door line, and a box over each person tracked, sized to the preview', () => {
    show(sessionOf());
    expect(screen.getByTestId('venue-smart-line-drawing')).toBeTruthy();
    fireEvent(screen.getByTestId('venue-smart-runtime-preview'), 'layout', {
      nativeEvent: { layout: { width: 300, height: 400 } },
    });
    const person = screen.getByTestId('venue-smart-runtime-track-7');
    expect(person.props).toMatchObject({ x: 120, y: 120 });
    expect(person.props.width).toBeCloseTo(60, 6);
    expect(person.props.height).toBeCloseTo(200, 6);
  });

  it('shows a table camera as tables in use, its taken tables drawn strong', () => {
    show(sessionOf({ view: { ...sessionOf().view, occupied: ['t2'], tracks: [] } }), TABLES);
    expect(screen.getByTestId('venue-smart-runtime-tables')).toHaveTextContent(
      'Tables in use: 1 of 2',
    );
    expect(screen.queryByTestId('venue-smart-line-drawing')).toBeNull();
    expect(screen.getByTestId('venue-smart-runtime-zone-t1')).toBeTruthy();
    expect(screen.getByTestId('venue-smart-runtime-zone-t2-in-use')).toBeTruthy();
    expect(screen.queryByTestId('venue-smart-runtime-in')).toBeNull();
  });

  it('offers Try again only for what a retry can fix', () => {
    const busy = sessionOf({ status: 'cameraBusy' });
    show(busy);
    expect(screen.getByTestId('venue-smart-runtime-status')).toHaveTextContent(
      'Camera busy. Another app may be using it.',
    );
    fireEvent.press(screen.getByTestId('venue-smart-runtime-retry'));
    expect(busy.retry).toHaveBeenCalled();
    screen.unmount();
    show(sessionOf({ status: 'modelFailed' }));
    expect(screen.getByTestId('venue-smart-runtime-status')).toHaveTextContent(
      'The counting model did not load',
    );
    expect(screen.queryByTestId('venue-smart-runtime-retry')).toBeNull();
  });

  it('asks for the camera in place of the picture while the phone may still ask', () => {
    const session = sessionOf({ permission: 'asking', status: 'starting' });
    show(session);
    expect(mockCamera).not.toHaveBeenCalled();
    expect(
      screen.getByText('The camera only counts people. No video or photo is saved or sent.'),
    ).toBeTruthy();
    fireEvent.press(screen.getByTestId('venue-smart-runtime-permission-action'));
    expect(session.requestPermission).toHaveBeenCalled();
  });

  it('points to the phone settings once the camera was refused', () => {
    const openSettings = jest.spyOn(Linking, 'openSettings').mockResolvedValue(undefined);
    show(sessionOf({ permission: 'denied', status: 'noPermission' }));
    expect(
      screen.getByText('The camera is blocked for this app. Turn it on in your phone settings.'),
    ).toBeTruthy();
    fireEvent.press(screen.getByTestId('venue-smart-runtime-permission-action'));
    expect(openSettings).toHaveBeenCalled();
    openSettings.mockRestore();
  });
});

describe('Test the line', () => {
  const step = () => screen.getByTestId('venue-smart-door-test-step');
  /** The door has counted this many in and out since counting started. */
  const walked = (inside: number, out: number) => {
    const session = sessionOf();
    mockSession.mockReturnValue({
      ...session,
      view: { ...session.view, totals: { ...session.view.totals, in: inside, out } },
    });
    screen.rerender(<CountingView camera={DOOR} token="device-session-token" onStop={onStop} />);
  };

  it('asks for a walk in, then out, counting only from when it began', () => {
    show(sessionOf());
    fireEvent.press(screen.getByTestId('venue-smart-door-test'));
    expect(step()).toHaveTextContent('Walk in through the door.');
    expect(screen.getByTestId('venue-smart-door-test-counts')).toHaveTextContent(
      'In this test: 0 in, 0 out',
    );
    expect(screen.getByText(/added to today/)).toBeTruthy();
    walked(4, 1);
    expect(step()).toHaveTextContent(/walk out/);
    expect(screen.getByTestId('venue-smart-door-test-counts')).toHaveTextContent(
      'In this test: 1 in, 0 out',
    );
    walked(4, 2);
    expect(step()).toHaveTextContent(/works/);
    fireEvent.press(screen.getByTestId('venue-smart-door-test-end'));
    expect(screen.queryByTestId('venue-smart-door-test-step')).toBeNull();
    // A second test starts from now, not from the first one.
    fireEvent.press(screen.getByTestId('venue-smart-door-test'));
    expect(step()).toHaveTextContent('Walk in through the door.');
  });

  it('says the sides are swapped when a walk in counted as out', () => {
    show(sessionOf());
    fireEvent.press(screen.getByTestId('venue-smart-door-test'));
    walked(3, 2);
    expect(step()).toHaveTextContent(/swap/i);
  });

  it('is not offered for tables, which have no line', () => {
    show(sessionOf(), TABLES);
    expect(screen.queryByTestId('venue-smart-door-test')).toBeNull();
  });
});

describe('the sync and power line', () => {
  it('says the rate and that the phone is charging, with nothing waiting', () => {
    show(sessionOf());
    expect(screen.getByTestId('venue-smart-runtime-power')).toHaveTextContent(
      '10 frames a second · Charging',
    );
    expect(screen.queryByTestId('venue-smart-runtime-pending')).toBeNull();
    expect(screen.queryByTestId('venue-smart-runtime-offline')).toBeNull();
    expect(screen.queryByTestId('venue-smart-runtime-dropped')).toBeNull();
  });

  it('says the charge left on battery, and only the rate when the phone cannot tell', () => {
    show(
      sessionOf({ fps: 5, power: { batteryLevel: 0.423, charging: false, lowPowerMode: false } }),
    );
    expect(screen.getByTestId('venue-smart-runtime-power')).toHaveTextContent(
      '5 frames a second · Battery 42%',
    );
    screen.unmount();
    show(sessionOf({ power: { batteryLevel: -1, charging: false, lowPowerMode: false } }));
    expect(screen.getByTestId('venue-smart-runtime-power')).toHaveTextContent(
      /^10 frames a second$/,
    );
  });

  it('warns while offline, says what waits and what was lost, and sends again on Retry sync', () => {
    const session = sessionOf({
      sync: { pending: 12, dropped: 3, problem: 'offline', add: jest.fn(), flush: jest.fn() },
    });
    show(session);
    expect(screen.getByTestId('venue-smart-runtime-offline')).toHaveTextContent(
      'No internet. Counting goes on and the counts send when you are back online.',
    );
    expect(screen.getByTestId('venue-smart-runtime-pending')).toHaveTextContent(
      '12 updates waiting to send',
    );
    expect(screen.getByTestId('venue-smart-runtime-dropped')).toHaveTextContent(
      '3 older updates could not be kept',
    );
    fireEvent.press(screen.getByTestId('venue-smart-runtime-sync'));
    expect(session.sync.flush).toHaveBeenCalled();
  });
});

describe('STATUS_COPY', () => {
  it('shows real words, never a raw key, for every status', () => {
    for (const status of Object.keys(STATUS_COPY) as CountingStatus[]) {
      show(sessionOf({ status }));
      expect(screen.getByTestId('venue-smart-runtime-status')).not.toHaveTextContent(
        /venueSmartCameras/,
      );
      expect(STATUS_COPY[status].key).toBe(`venueSmartCameras.runtime.status.${status}`);
      screen.unmount();
    }
  });
});
