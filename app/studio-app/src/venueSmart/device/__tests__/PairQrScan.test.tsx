import { Linking } from 'react-native';
import { act, fireEvent, screen } from '@testing-library/react-native';
import { logs } from '@duncit/logs';

import { renderWithProviders } from '@/utils/test-utils';

import { PREVIEW } from '../__fixtures__/device';
import { PairDeviceScreen } from '../PairDeviceScreen';
import { PairQrScanner } from '../PairQrScanner';
import { VenueDevicePairingPreviewDocument } from '../queries';

type Permission = { granted: boolean; canAskAgain: boolean } | null;
type Scan = (result: { data: string }) => void;

const mockRequest = jest.fn();
const mockAsk = jest.fn();
let mockPermission: Permission = null;
let mockCameraProps: { barcodeScannerSettings?: unknown; onBarcodeScanned?: Scan } = {};

jest.mock('expo-camera', () => {
  const { View } = jest.requireActual('react-native');
  return {
    useCameraPermissions: () => [mockPermission, mockAsk],
    CameraView: (
      props: typeof mockCameraProps & { testID?: string; accessibilityLabel?: string },
    ) => {
      mockCameraProps = props;
      return <View testID={props.testID} accessibilityLabel={props.accessibilityLabel} />;
    },
  };
});
jest.mock('@/services/graphql.client', () => ({
  graphqlRequest: (...args: unknown[]) => mockRequest(...args),
}));
jest.mock('@react-navigation/native', () => ({
  ...jest.requireActual('@react-navigation/native'),
  useRoute: () => ({ params: undefined }),
  useNavigation: () => ({ navigate: jest.fn(), goBack: jest.fn(), canGoBack: () => true }),
}));

const GRANTED = { granted: true, canAskAgain: true };
const scan = (data: string) => act(() => mockCameraProps.onBarcodeScanned?.({ data }));

beforeEach(() => {
  mockRequest.mockReset();
  mockAsk.mockReset().mockResolvedValue(GRANTED);
  mockPermission = GRANTED;
  mockCameraProps = {};
  jest.spyOn(logs.mobileApp, 'warn').mockImplementation(() => undefined);
});

describe('Pair this device: scan the QR', () => {
  it('reads the owner’s QR and checks its code, then shows what it joins', async () => {
    mockRequest.mockImplementation(async (doc: unknown) =>
      doc === VenueDevicePairingPreviewDocument ? { previewVenuePairing: PREVIEW } : null,
    );
    renderWithProviders(<PairDeviceScreen />);
    expect(screen.queryByTestId('field-code')).toBeNull();
    expect(screen.queryByTestId('pair-code-next')).toBeNull();
    expect(screen.getByLabelText('Camera view for scanning the pairing QR code')).toBeTruthy();
    expect(mockCameraProps.barcodeScannerSettings).toEqual({ barcodeTypes: ['qr'] });
    await scan('duncitvenue://pair?code=654321');
    expect(mockRequest).toHaveBeenCalledWith(VenueDevicePairingPreviewDocument, {
      code: '654321',
    });
    expect(await screen.findByText('Join this venue?')).toBeTruthy();
  });

  it('says a QR that is not a pairing code does not work, back on the code step', async () => {
    renderWithProviders(<PairDeviceScreen />);
    await scan('https://duncit.com');
    expect(screen.getByText('This code does not work. Ask the owner for a new one.')).toBeTruthy();
    expect(screen.getByTestId('field-code')).toBeTruthy();
    expect(mockRequest).not.toHaveBeenCalled();
  });

  it('goes to typing the code, and back to scanning', () => {
    renderWithProviders(<PairDeviceScreen />);
    fireEvent.press(screen.getByTestId('pair-qr-type'));
    expect(screen.getByTestId('field-code')).toBeTruthy();
    expect(screen.queryByTestId('pair-qr-scanner')).toBeNull();
    fireEvent.press(screen.getByTestId('pair-code-scan'));
    expect(screen.getByTestId('pair-qr-camera')).toBeTruthy();
  });
});

describe('PairQrScanner', () => {
  const onScanned = jest.fn();
  const onClose = jest.fn();
  const renderScanner = () =>
    renderWithProviders(<PairQrScanner onScanned={onScanned} onClose={onClose} />);
  beforeEach(() => {
    onScanned.mockReset();
    onClose.mockReset();
  });

  it('hands over only the first code the camera reads', async () => {
    renderScanner();
    await scan('duncitvenue://pair?code=111111');
    await scan('duncitvenue://pair?code=222222');
    expect(onScanned).toHaveBeenCalledTimes(1);
    expect(onScanned).toHaveBeenCalledWith('duncitvenue://pair?code=111111');
  });

  it('asks for the camera by itself once, and again only on a tap', () => {
    mockPermission = { granted: false, canAskAgain: true };
    renderScanner();
    expect(mockAsk).toHaveBeenCalledTimes(1);
    expect(screen.queryByTestId('pair-qr-camera')).toBeNull();
    expect(screen.getByTestId('pair-qr-note')).toHaveTextContent(/Allow the camera to scan/);
    fireEvent.press(screen.getByTestId('pair-qr-allow'));
    expect(mockAsk).toHaveBeenCalledTimes(2);
  });

  it('points to the phone settings once the camera was refused for good', () => {
    const settings = jest.spyOn(Linking, 'openSettings').mockResolvedValue(undefined);
    mockPermission = { granted: false, canAskAgain: false };
    renderScanner();
    expect(mockAsk).not.toHaveBeenCalled();
    expect(screen.getByTestId('pair-qr-note')).toHaveTextContent(/camera is blocked/);
    fireEvent.press(screen.getByTestId('pair-qr-settings'));
    expect(settings).toHaveBeenCalled();
    fireEvent.press(screen.getByTestId('pair-qr-type'));
    expect(onClose).toHaveBeenCalled();
  });

  it('shows only the way back to typing while the permission is still being read', () => {
    mockPermission = null;
    renderScanner();
    expect(screen.queryByTestId('pair-qr-camera')).toBeNull();
    expect(screen.queryByTestId('pair-qr-note')).toBeNull();
    expect(screen.getByTestId('pair-qr-type')).toBeTruthy();
  });
});
