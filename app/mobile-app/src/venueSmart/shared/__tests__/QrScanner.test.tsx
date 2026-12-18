import { Linking } from 'react-native';
import { act, fireEvent, screen } from '@testing-library/react-native';

import { renderWithProviders } from '@/utils/test-utils';

import { QrScanner } from '../QrScanner';

type Permission = { granted: boolean; canAskAgain: boolean } | null;
type Props = { barcodeScannerSettings?: unknown; onBarcodeScanned?: (r: { data: string }) => void };

const mockAsk = jest.fn();
let mockPermission: Permission = null;
let mockCameraProps: Props = {};

jest.mock('expo-camera', () => {
  const { View } = jest.requireActual('react-native');
  return {
    useCameraPermissions: () => [mockPermission, mockAsk],
    CameraView: (props: Props & { testID?: string; accessibilityLabel?: string }) => {
      mockCameraProps = props;
      return <View testID={props.testID} accessibilityLabel={props.accessibilityLabel} />;
    },
  };
});

const COPY = {
  view: 'Live picture',
  hint: 'Point at the QR',
  ask: 'Allow the camera to scan',
  allow: 'Allow',
  blocked: 'The camera is blocked',
  settings: 'Open settings',
  close: 'Type instead',
};
const onScanned = jest.fn();
const onClose = jest.fn();

function show(permission: Permission) {
  mockPermission = permission;
  return renderWithProviders(
    <QrScanner copy={COPY} testID="qr" onScanned={onScanned} onClose={onClose} />,
  );
}

beforeEach(() => {
  mockAsk.mockReset().mockResolvedValue({ granted: true, canAskAgain: true });
  onScanned.mockReset();
  onClose.mockReset();
  mockCameraProps = {};
});

it('reads QR codes only, and hands over just the first one', () => {
  show({ granted: true, canAskAgain: true });
  expect(screen.getByLabelText('Live picture')).toBeTruthy();
  expect(screen.getByText('Point at the QR')).toBeTruthy();
  expect(mockCameraProps.barcodeScannerSettings).toEqual({ barcodeTypes: ['qr'] });
  act(() => {
    mockCameraProps.onBarcodeScanned?.({ data: 'first' });
    mockCameraProps.onBarcodeScanned?.({ data: 'second' });
  });
  expect(onScanned.mock.calls).toEqual([['first']]);
});

it('reads other codes where the place asks for them', () => {
  mockPermission = { granted: true, canAskAgain: true };
  const codes = { barcodeTypes: ['ean13' as const] };
  renderWithProviders(
    <QrScanner copy={COPY} testID="qr" codes={codes} onScanned={onScanned} onClose={onClose} />,
  );
  expect(mockCameraProps.barcodeScannerSettings).toBe(codes);
});

it('asks for the camera while the phone may still ask', () => {
  show({ granted: false, canAskAgain: true });
  expect(screen.getByTestId('qr-note')).toHaveTextContent('Allow the camera to scan');
  expect(screen.queryByTestId('qr-camera')).toBeNull();
  fireEvent.press(screen.getByTestId('qr-allow'));
  expect(mockAsk).toHaveBeenCalledTimes(1);
});

it('points to the phone settings once the camera is refused for good', () => {
  const open = jest.spyOn(Linking, 'openSettings').mockResolvedValue(undefined);
  show({ granted: false, canAskAgain: false });
  expect(screen.getByTestId('qr-note')).toHaveTextContent('The camera is blocked');
  fireEvent.press(screen.getByTestId('qr-settings'));
  expect(open).toHaveBeenCalledTimes(1);
  open.mockRestore();
});

it('offers typing even before the phone has answered about the camera', () => {
  show(null);
  expect(screen.queryByTestId('qr-note')).toBeNull();
  fireEvent.press(screen.getByTestId('qr-type'));
  expect(onClose).toHaveBeenCalledTimes(1);
});
