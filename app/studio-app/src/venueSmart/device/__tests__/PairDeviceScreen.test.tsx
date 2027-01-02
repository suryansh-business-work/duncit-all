import { act, fireEvent, screen, within } from '@testing-library/react-native';
import { logs } from '@duncit/logs';

import { ApiError } from '@/utils/errors';
import { renderWithProviders } from '@/utils/test-utils';

import { JOINED, PREVIEW, SESSION } from '../__fixtures__/device';
import { useDeviceSessionStore } from '../deviceSession.store';
import { PairDeviceScreen } from '../PairDeviceScreen';
import {
  VenueDeviceAcceptPairingDocument,
  VenueDeviceDeclinePairingDocument,
  VenueDevicePairingPreviewDocument,
} from '../queries';
import { DEVICE_PAIRING_SCREENS, PAIR_DEVICE_PATH } from '../routes';

const mockRequest = jest.fn();
let mockParams: { code?: string } | undefined;
jest.mock('@/services/graphql.client', () => ({
  graphqlRequest: (...args: unknown[]) => mockRequest(...args),
}));
jest.mock('@react-navigation/native', () => ({
  ...jest.requireActual('@react-navigation/native'),
  useRoute: () => ({ params: mockParams }),
  useNavigation: () => ({ navigate: jest.fn(), goBack: jest.fn(), canGoBack: () => true }),
}));
jest.mock('expo-camera', () => ({
  useCameraPermissions: () => [{ granted: true, canAskAgain: true }, jest.fn()],
  CameraView: () => null,
}));
jest.mock('../deviceSession', () => ({
  loadDeviceSession: jest.fn(async () => null),
  saveDeviceSession: jest.fn(async () => undefined),
  clearDeviceSession: jest.fn(async () => undefined),
}));

const INITIAL = useDeviceSessionStore.getState();
const invalid = () => new ApiError('bad', 400, { code: 'VENUE_PAIRING_CODE_INVALID' });
let warn: jest.SpyInstance;

beforeEach(() => {
  useDeviceSessionStore.setState(INITIAL, true);
  mockRequest.mockReset();
  mockParams = undefined;
  warn = jest.spyOn(logs.mobileApp, 'warn').mockImplementation(() => undefined);
});
afterEach(() => warn.mockRestore());

/** Answers each pairing call from a map of document → result (or error). */
const serve = (answers: Map<unknown, unknown>) =>
  mockRequest.mockImplementation(async (doc: unknown) => {
    const answer = answers.get(doc);
    if (answer instanceof Error) throw answer;
    return answer;
  });

/** The scanner is open already: typing is one tap away. */
const typeCode = async (code: string) => {
  fireEvent.press(screen.getByTestId('pair-qr-type'));
  fireEvent.changeText(screen.getByTestId('field-code'), code);
  await act(async () => fireEvent.press(screen.getByTestId('pair-code-next')));
};

describe('the code step', () => {
  it('opens on the QR scanner, with the six digits one tap away', () => {
    renderWithProviders(<PairDeviceScreen />);
    expect(screen.getByText('Pair this device')).toBeTruthy();
    expect(screen.getByText(/Scan the QR on the owner’s phone/)).toBeTruthy();
    expect(screen.getByTestId('pair-qr-scanner')).toBeTruthy();
    expect(screen.queryByLabelText('Pairing code')).toBeNull();
    fireEvent.press(screen.getByTestId('pair-qr-type'));
    expect(screen.queryByTestId('pair-qr-scanner')).toBeNull();
    expect(screen.getByLabelText('Pairing code')).toBeTruthy();
  });

  it('refuses fewer than six digits and asks nothing', async () => {
    renderWithProviders(<PairDeviceScreen />);
    await typeCode('1234');
    expect(await screen.findByText('Type all 6 digits')).toBeTruthy();
    expect(mockRequest).not.toHaveBeenCalled();
  });

  it('says plainly when the code does not work, logging its code but never the pairing code', async () => {
    serve(new Map([[VenueDevicePairingPreviewDocument, invalid()]]));
    renderWithProviders(<PairDeviceScreen />);
    await typeCode('123456');
    expect(screen.getByText('This code does not work. Ask the owner for a new one.')).toBeTruthy();
    expect(screen.getByTestId('pairing-note').props.role).toBe('alert');
    expect(warn).toHaveBeenCalledWith('venue-device', 'pairing-preview', {
      code: 'VENUE_PAIRING_CODE_INVALID',
    });
    expect(JSON.stringify(warn.mock.calls)).not.toContain('123456');
  });

  it('asks the device to wait after too many wrong codes', async () => {
    serve(
      new Map([
        [
          VenueDevicePairingPreviewDocument,
          new ApiError('x', 429, { code: 'VENUE_PAIRING_LOCKED' }),
        ],
      ]),
    );
    renderWithProviders(<PairDeviceScreen />);
    await typeCode('123456');
    expect(
      screen.getByText('Too many wrong codes. Wait a few minutes, then try again.'),
    ).toBeTruthy();
  });
});

describe('the review step', () => {
  const review = async () => {
    renderWithProviders(<PairDeviceScreen />);
    await typeCode('123456');
  };

  it('shows the venue, the job and the name the code joins', async () => {
    serve(new Map([[VenueDevicePairingPreviewDocument, { previewVenuePairing: PREVIEW }]]));
    await review();
    expect(mockRequest).toHaveBeenCalledWith(VenueDevicePairingPreviewDocument, { code: '123456' });
    expect(screen.getByText('Join this venue?')).toBeTruthy();
    expect(screen.getByTestId('pair-review-venue-value').props.children).toBe('Blue Cup Cafe');
    expect(screen.getByText('12 Hazratganj, Lucknow')).toBeTruthy();
    expect(screen.getByTestId('pair-review-name-value').props.children).toBe('Counter tablet');
    // The facts sit on their own card; Join and Decline sit on the page under it.
    const facts = within(screen.getByTestId('pair-review-facts'));
    expect(facts.getByTestId('pair-review-name')).toBeTruthy();
    expect(facts.queryByTestId('pair-review-join')).toBeNull();
    expect(screen.getByTestId('pair-review-job-value').props.children).not.toBe('');
  });

  it('joins and keeps the session, which turns this phone into the device', async () => {
    serve(
      new Map<unknown, unknown>([
        [VenueDevicePairingPreviewDocument, { previewVenuePairing: PREVIEW }],
        [VenueDeviceAcceptPairingDocument, { acceptVenuePairing: JOINED }],
      ]),
    );
    await review();
    await act(async () => fireEvent.press(screen.getByTestId('pair-review-join')));
    expect(useDeviceSessionStore.getState().session).toEqual(SESSION);
  });

  it('stays on the review with a plain line when joining fails', async () => {
    serve(
      new Map<unknown, unknown>([
        [VenueDevicePairingPreviewDocument, { previewVenuePairing: PREVIEW }],
        [VenueDeviceAcceptPairingDocument, new ApiError('Network error.')],
      ]),
    );
    await review();
    await act(async () => fireEvent.press(screen.getByTestId('pair-review-join')));
    expect(
      screen.getByText('Could not reach Duncit. Check the internet and try again.'),
    ).toBeTruthy();
    expect(useDeviceSessionStore.getState().session).toBeNull();
  });

  it('declines the code and goes back to the code step with a calm note', async () => {
    serve(
      new Map<unknown, unknown>([
        [VenueDevicePairingPreviewDocument, { previewVenuePairing: PREVIEW }],
        [VenueDeviceDeclinePairingDocument, { declineVenuePairing: true }],
      ]),
    );
    await review();
    await act(async () => fireEvent.press(screen.getByTestId('pair-review-decline')));
    expect(mockRequest).toHaveBeenCalledWith(VenueDeviceDeclinePairingDocument, { code: '123456' });
    expect(screen.getByTestId('pair-code-step')).toBeTruthy();
    expect(screen.getByText('Code declined. This device did not join.')).toBeTruthy();
    expect(screen.getByTestId('pairing-note').props.role).toBeUndefined();
  });

  it('goes back to the code step to use another code', async () => {
    serve(new Map([[VenueDevicePairingPreviewDocument, { previewVenuePairing: PREVIEW }]]));
    await review();
    fireEvent.press(screen.getByTestId('pair-review-change'));
    expect(screen.getByTestId('pair-code-step')).toBeTruthy();
    expect(screen.queryByTestId('pairing-note')).toBeNull();
  });
});

describe('a scanned QR link', () => {
  it('fills in the code and checks it at once', async () => {
    mockParams = { code: '123 456' };
    serve(new Map([[VenueDevicePairingPreviewDocument, { previewVenuePairing: PREVIEW }]]));
    renderWithProviders(<PairDeviceScreen />);
    // Nothing to scan: the code came with the link.
    expect(screen.queryByTestId('pair-qr-scanner')).toBeNull();
    expect(await screen.findByText('Join this venue?')).toBeTruthy();
    expect(mockRequest).toHaveBeenCalledWith(VenueDevicePairingPreviewDocument, { code: '123456' });
  });

  it('ignores a link without a usable code', () => {
    mockParams = { code: 'abc' };
    renderWithProviders(<PairDeviceScreen />);
    expect(screen.getByTestId('pair-code-step')).toBeTruthy();
    expect(mockRequest).not.toHaveBeenCalled();
  });
});

it('registers the screen at the QR link path', () => {
  expect(DEVICE_PAIRING_SCREENS.PairDevice).toBe(PairDeviceScreen);
  expect(PAIR_DEVICE_PATH).toBe('pair');
});
