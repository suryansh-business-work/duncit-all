import { act, fireEvent, renderHook, screen } from '@testing-library/react-native';
import { logs } from '@duncit/logs';
import { VENUE_CAMERA_JOIN_CHECK_MS } from '@duncit/utils';

import { VenueCameraKind, VenueCameraPurpose, VenueDeviceRole } from '@/generated/graphql/graphql';
import { ApiError } from '@/utils/errors';
import { renderWithProviders } from '@/utils/test-utils';

import {
  CreateVenueSmartPairingCodeDocument,
  VenueSmartDevicesDocument,
} from '../../devices/queries';
import { AddCameraScreen } from '../AddCameraScreen';
import { VenueSmartCamerasDocument } from '../queries';
import { usePairCamera } from '../usePairCamera';
import { answerFrom, CAMERA_PHONE, DOOR_CAMERA, pairingCode } from '../__fixtures__/cameras';

/** "Another phone" becomes a camera by one QR: no form, no second step on the camera list. */
const mockRequest = jest.fn();
const mockReplace = jest.fn();

jest.mock('@/services/graphql.client', () => ({
  graphqlRequest: (...args: unknown[]) => mockRequest(...args),
}));
jest.mock('@/hooks/useFeatureFlag', () => ({
  usePublicFeatureFlags: () => [
    { key: 'venue_smart_phone_cameras', enabled: true },
    { key: 'venue_smart_footfall', enabled: true },
    { key: 'venue_smart_table_monitoring', enabled: true },
  ],
}));
jest.mock('@/hooks/useMyVenues', () => ({
  useMyVenues: () => ({ venueId: 'v1', isLoading: false, error: null }),
}));
jest.mock('@react-navigation/native', () => ({
  ...jest.requireActual('@react-navigation/native'),
  useNavigation: () => ({
    navigate: jest.fn(),
    replace: mockReplace,
    goBack: jest.fn(),
    canGoBack: () => true,
  }),
}));

const NEW = { ...DOOR_CAMERA, id: 'c-new', name: 'Door camera 2' };
const DEVICES = { venueDevices: { management: [], local_ai: [CAMERA_PHONE] } };
/** What the venue has now; a test adds the phone that joined. */
let cameras: { id: string; name: string }[] = [];
let codes = 0;

/** A code that works for a minute, a new one each time. */
const nextCode = () => {
  codes += 1;
  return pairingCode(`12345${codes}`, 60);
};
const serve = (over: [unknown, unknown][] = []) =>
  mockRequest.mockImplementation(
    answerFrom(
      new Map<unknown, unknown>([
        [VenueSmartCamerasDocument, () => ({ venueCameraSources: { sources: cameras } })],
        [CreateVenueSmartPairingCodeDocument, nextCode],
        [VenueSmartDevicesDocument, DEVICES],
        ...over,
      ]),
    ),
  );
const inputs = () =>
  mockRequest.mock.calls
    .filter(([doc]) => doc === CreateVenueSmartPairingCodeDocument)
    .map(([, vars]) => (vars as { input: unknown }).input);
const pass = (ms: number) => act(async () => jest.advanceTimersByTimeAsync(ms));
const check = () => pass(VENUE_CAMERA_JOIN_CHECK_MS);
const press = (id: string) => act(async () => fireEvent.press(screen.getByTestId(id)));
const qr = () => screen.getByTestId('venue-smart-pair-qr').props.source.uri;

/** Another phone, what it watches, and on to its QR. */
async function toPairing(purpose = VenueCameraPurpose.Entry) {
  renderWithProviders(<AddCameraScreen />);
  await press(`venue-smart-camera-kind-${VenueCameraKind.Phone}`);
  await press('venue-smart-camera-next');
  await press(`venue-smart-camera-purpose-${purpose}`);
  await press('venue-smart-camera-next');
}

/** From now on a check only answers, with the phone joined, when told to. */
function holdChecks() {
  const answers: (() => void)[] = [];
  const slow = () =>
    new Promise((resolve) => {
      answers.push(() => resolve({ venueCameraSources: { sources: [...cameras, NEW] } }));
    });
  serve([[VenueSmartCamerasDocument, slow]]);
  return answers;
}

beforeEach(() => {
  jest.useFakeTimers();
  cameras = [{ ...DOOR_CAMERA, name: 'Door camera' }];
  codes = 0;
  mockRequest.mockReset();
  mockReplace.mockReset();
  jest.spyOn(logs.mobileApp, 'warn').mockImplementation(() => undefined);
  jest.spyOn(logs.mobileApp, 'error').mockImplementation(() => undefined);
  serve();
});
afterEach(() => jest.useRealTimers());

describe('Another phone as a camera', () => {
  it('shows its QR at once under the next free name, and opens the camera when the phone joins', async () => {
    await toPairing();
    expect(screen.getByTestId('venue-smart-camera-step')).toHaveTextContent('Step 3 of 3');
    expect(qr()).toBe('data:image/png;base64,QR123451');
    expect(screen.getByTestId('venue-smart-pair-waiting')).toHaveTextContent(
      'Waiting for the other phone to join',
    );
    expect(inputs()).toEqual([
      {
        venue_id: 'v1',
        role: VenueDeviceRole.Camera,
        device_name: 'Door camera 2',
        camera: { name: 'Door camera 2', purpose: VenueCameraPurpose.Entry },
      },
    ]);
    // Nothing to save here: the phone that scans it finishes the job.
    expect(screen.queryByTestId('venue-smart-camera-next')).toBeNull();
    await check();
    expect(mockReplace).not.toHaveBeenCalled();
    cameras = [...cameras, NEW];
    await check();
    expect(mockReplace.mock.calls).toEqual([['VenueSmartCamera', { id: 'c-new' }]]);
    await check();
    expect(mockReplace).toHaveBeenCalledTimes(1);
  });

  it('says the code has run out, and gives a new one that still finds the phone', async () => {
    cameras = [];
    await toPairing(VenueCameraPurpose.Tables);
    expect(screen.getByTestId('venue-smart-pair-countdown')).toHaveTextContent('Works for 1:00');
    await pass(60_000);
    expect(screen.getByTestId('venue-smart-pair-countdown')).toHaveTextContent(
      'This code has run out. Get a new one.',
    );
    expect(screen.queryByTestId('venue-smart-pair-waiting')).toBeNull();
    // The phone scanned the first code in its last second: it still counts as the one that joined.
    cameras = [NEW];
    await press('venue-smart-pair-camera-new');
    expect(qr()).toBe('data:image/png;base64,QR123452');
    expect(screen.getByTestId('venue-smart-pair-waiting')).toBeTruthy();
    expect(inputs()[1]).toMatchObject({
      camera: { name: 'Tables camera', purpose: VenueCameraPurpose.Tables },
    });
    await check();
    expect(mockReplace.mock.calls).toEqual([['VenueSmartCamera', { id: 'c-new' }]]);
  });

  it('waits on a spinner, says why no code came, and tries again', async () => {
    let refuse: (error: Error) => void = () => undefined;
    const slow = () =>
      new Promise((_resolve, reject) => {
        refuse = reject;
      });
    serve([[CreateVenueSmartPairingCodeDocument, slow]]);
    await toPairing();
    expect(screen.getByTestId('venue-smart-pair-camera-loading')).toBeTruthy();
    await act(async () => refuse(new ApiError('Too many devices', 200, { code: 'LIMIT' })));
    expect(screen.queryByTestId('venue-smart-pair-camera-loading')).toBeNull();
    expect(screen.getByTestId('venue-smart-pair-camera-error')).toHaveTextContent(
      'Too many devices',
    );
    expect(screen.queryByTestId('venue-smart-pair-qr')).toBeNull();
    serve();
    await press('venue-smart-pair-camera-new');
    expect(screen.queryByTestId('venue-smart-pair-camera-error')).toBeNull();
    expect(qr()).toBe('data:image/png;base64,QR123451');
  });

  it('makes no code while it does not know which cameras are there', async () => {
    serve([[VenueSmartCamerasDocument, new Error('Network request failed')]]);
    await toPairing();
    expect(screen.getByTestId('venue-smart-pair-camera-error')).toHaveTextContent(
      'Network request failed',
    );
    expect(inputs()).toEqual([]);
  });

  it('keeps looking after a check that failed', async () => {
    await toPairing();
    serve([[VenueSmartCamerasDocument, new Error('Network request failed')]]);
    await check();
    expect(qr()).toBe('data:image/png;base64,QR123451');
    cameras = [...cameras, NEW];
    serve();
    await check();
    expect(mockReplace).toHaveBeenCalledWith('VenueSmartCamera', { id: 'c-new' });
  });

  it('opens the camera once when two slow checks both find it', async () => {
    await toPairing();
    const answers = holdChecks();
    await check();
    await check();
    expect(answers).toHaveLength(2);
    await act(async () => answers.forEach((answer) => answer()));
    expect(mockReplace).toHaveBeenCalledTimes(1);
  });

  it('picks a phone that is already added instead, and Back returns to the QR', async () => {
    await toPairing();
    const answers = holdChecks();
    await check();
    await press('venue-smart-pair-camera-added');
    expect(screen.queryByTestId('venue-smart-pair-camera')).toBeNull();
    expect(screen.getByTestId('venue-smart-camera-device-d3')).toBeTruthy();
    // The check that was still out does not take the owner away from the form.
    expect(answers).toHaveLength(1);
    await act(async () => answers[0]?.());
    expect(mockReplace).not.toHaveBeenCalled();
    serve();
    await press('venue-smart-camera-back');
    expect(screen.getByTestId('venue-smart-camera-step')).toHaveTextContent('Step 2 of 3');
    await press('venue-smart-camera-next');
    expect(qr()).toBe('data:image/png;base64,QR123452');
  });

  it('stops looking once the step is left', async () => {
    await toPairing();
    await press('venue-smart-camera-back');
    mockRequest.mockClear();
    await check();
    expect(mockRequest).not.toHaveBeenCalled();
  });
});

describe('usePairCamera', () => {
  it('makes one code by itself, and the next only when asked', async () => {
    const { rerender, result } = renderHook(
      ({ purpose }: { purpose: VenueCameraPurpose }) => usePairCamera('v1', purpose, jest.fn()),
      { initialProps: { purpose: VenueCameraPurpose.Entry } },
    );
    await act(async () => undefined);
    rerender({ purpose: VenueCameraPurpose.Tables });
    await act(async () => undefined);
    expect(inputs()).toHaveLength(1);
    await act(async () => result.current.renew());
    expect(inputs()[1]).toMatchObject({ camera: { purpose: VenueCameraPurpose.Tables } });
  });
});
