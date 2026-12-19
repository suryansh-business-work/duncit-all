import { act, fireEvent, screen } from '@testing-library/react-native';

import { renderWithProviders } from '@/utils/test-utils';

import type { LiveDemand, LivePublisher } from '../../live/livePublisher';
import type { StreamProblem } from '../network/networkCamera';
import type { NetworkCountingStatus } from '../network/networkStatus';
import { RunningCamera } from '../processor/RunningCamera';
import { NETWORK_DOOR, NETWORK_TABLES, networkCounting } from '../__fixtures__/networkCamera';
import { fakeRtspFrames } from '../__fixtures__/rtspFrames';

const mockCounting = jest.fn();
jest.mock('../network/useNetworkCounting', () => ({
  useNetworkCounting: (...args: unknown[]) => mockCounting(...args),
}));

const retry = jest.fn();
const onStop = jest.fn();
const onFixPassword = jest.fn();
const TEST_ID = 'venue-smart-processor-camera-n1';

function show(
  status: NetworkCountingStatus,
  problem: StreamProblem | null = null,
  camera = NETWORK_DOOR,
  publisher: LivePublisher | null = null,
) {
  mockCounting.mockReturnValue(networkCounting({ status, problem, retry }));
  renderWithProviders(
    <RunningCamera
      camera={camera}
      token="device-session-token"
      credentials={{ username: 'admin', password: 'cam-secret' }}
      frames={fakeRtspFrames()}
      pump={{ add: jest.fn(), remove: jest.fn(), tick: jest.fn() }}
      publisher={publisher}
      onStop={onStop}
      onFixPassword={onFixPassword}
    />,
  );
}

beforeEach(() => {
  mockCounting.mockReset();
  retry.mockReset();
  onStop.mockReset();
  onFixPassword.mockReset();
});

describe('RunningCamera', () => {
  it('shows the state, the running door counts, how the sync goes, and Stop', () => {
    show('counting');
    expect(screen.getByTestId(`${TEST_ID}-status`)).toHaveTextContent('Counting');
    expect(screen.getByTestId('venue-smart-runtime-in')).toHaveTextContent('7');
    expect(screen.getByTestId('venue-smart-runtime-out')).toHaveTextContent('2');
    expect(screen.getByTestId('venue-smart-runtime-power')).toHaveTextContent(
      'Keep this screen open and the phone on its charger.',
    );
    expect(screen.getByText('2 updates waiting to send')).toBeTruthy();
    expect(screen.queryByTestId(`${TEST_ID}-problem`)).toBeNull();
    expect(screen.queryByTestId(`${TEST_ID}-retry`)).toBeNull();
    fireEvent.press(screen.getByTestId(`${TEST_ID}-stop`));
    expect(onStop).toHaveBeenCalledTimes(1);
  });

  it('says when somebody at the venue watches it live', () => {
    let tell: (demand: LiveDemand) => void = () => undefined;
    const publisher: LivePublisher = {
      add: (cameraId, onDemand) => {
        expect(cameraId).toBe('n1');
        tell = onDemand;
        return jest.fn();
      },
      picture: jest.fn(),
      stop: jest.fn(),
    };
    show('counting', null, NETWORK_DOOR, publisher);
    expect(screen.queryByTestId(`${TEST_ID}-watching`)).toBeNull();
    act(() => tell({ watching: 1, fps: 0 }));
    expect(screen.getByTestId(`${TEST_ID}-watching`)).toHaveTextContent(
      'The venue is watching this camera live',
    );
  });

  it('shows a table camera’s tables in use', () => {
    show('counting', null, NETWORK_TABLES);
    expect(screen.getByTestId('venue-smart-runtime-tables')).toHaveTextContent(
      'Tables in use: 1 of 2',
    );
  });

  it.each<[NetworkCountingStatus, string]>([
    ['connecting', 'Connecting to the camera'],
    ['paused', 'Paused by the venue'],
    ['off', 'Counting is switched off'],
    ['signedOut', 'This phone was removed from the venue'],
  ])('says %s plainly', (status, words) => {
    show(status);
    expect(screen.getByTestId(`${TEST_ID}-status`)).toHaveTextContent(words);
  });

  it('says why it is reconnecting while it tries again by itself', () => {
    show('reconnecting', 'unreachable');
    expect(screen.getByTestId(`${TEST_ID}-status`)).toHaveTextContent(
      'Reconnecting. Counting resumes when the picture is back.',
    );
    expect(screen.getByTestId(`${TEST_ID}-problem`)).toHaveTextContent(
      'The camera cannot be reached. Check it is on and on the same Wi-Fi as this phone.',
    );
    expect(screen.queryByTestId(`${TEST_ID}-retry`)).toBeNull();
  });

  it('sends the staff to the camera’s page when the camera refused the password', () => {
    show('error', 'authFailed');
    expect(screen.getByTestId(`${TEST_ID}-problem`)).toHaveTextContent(
      'The camera refused the username or password. Check them on this device.',
    );
    expect(screen.queryByTestId(`${TEST_ID}-retry`)).toBeNull();
    fireEvent.press(screen.getByTestId(`${TEST_ID}-fix-password`));
    expect(onFixPassword).toHaveBeenCalledTimes(1);
  });

  it.each<[StreamProblem, string]>([
    ['codecUnsupported', 'Set the camera’s stream to H.264'],
    ['ended', 'The camera stopped sending pictures.'],
    ['failed', 'The camera’s stream could not be opened.'],
    ['tooMany', 'Stop one first.'],
  ])('offers Try again when the stream stopped with %s', (problem, words) => {
    show('error', problem);
    expect(screen.getByTestId(`${TEST_ID}-problem`)).toHaveTextContent(words, { exact: false });
    expect(screen.queryByTestId(`${TEST_ID}-fix-password`)).toBeNull();
    fireEvent.press(screen.getByTestId(`${TEST_ID}-retry`));
    expect(retry).toHaveBeenCalledTimes(1);
  });

  it('offers Try again when another device holds the camera, with no stale reason shown', () => {
    show('leaseLost', 'ended');
    expect(screen.getByTestId(`${TEST_ID}-status`)).toHaveTextContent(
      'Another device is counting this camera',
    );
    expect(screen.queryByTestId(`${TEST_ID}-problem`)).toBeNull();
    fireEvent.press(screen.getByTestId(`${TEST_ID}-retry`));
    expect(retry).toHaveBeenCalledTimes(1);
  });
});
