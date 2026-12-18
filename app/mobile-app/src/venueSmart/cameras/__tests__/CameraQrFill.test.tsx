import { useForm } from 'react-hook-form';
import { act, fireEvent, screen } from '@testing-library/react-native';
import { addVenueCameraDefaults } from '@duncit/forms/schemas';
import { logs } from '@duncit/logs';

import { VenueCameraKind, VenueCameraPurpose } from '@/generated/graphql/graphql';
import { renderWithProviders } from '@/utils/test-utils';

import type { AddCameraValues } from '../cameraCopy';
import { CAMERA_SIGN_IN_DEFAULTS } from '../cameraSignIn.types';
import { NetworkFields } from '../NetworkFields';

type Scan = (result: { data: string }) => void;
let mockScan: Scan | undefined;
let mockKeeps = false;

jest.mock('expo-camera', () => ({
  useCameraPermissions: () => [{ granted: true, canAskAgain: true }, jest.fn()],
  CameraView: ({ onBarcodeScanned }: { onBarcodeScanned: Scan }) => {
    mockScan = onBarcodeScanned;
    return null;
  },
}));
// The Duncit app keeps no sign-in; Venue Studio (mockKeeps) does.
jest.mock('@/venueSmart/cameras/cameraSignIn', () => ({
  CameraSignInFields: () => null,
  get keepsCameraSignIn() {
    return mockKeeps;
  },
}));

let values: () => AddCameraValues;
function Form({ kind }: Readonly<{ kind: VenueCameraKind }>) {
  const { control, setValue, getValues } = useForm<AddCameraValues>({
    defaultValues: {
      ...addVenueCameraDefaults<VenueCameraKind, VenueCameraPurpose>(),
      ...CAMERA_SIGN_IN_DEFAULTS,
      port: '37777',
      path: '/old',
    },
  });
  values = getValues;
  return <NetworkFields control={control} setValue={setValue} kind={kind} adding />;
}

const QR = 'rtsp://admin:Venue%232026@192.168.1.20:8554/Streaming/Channels/302';
function scan(data: string, kind = VenueCameraKind.NvrChannel) {
  renderWithProviders(<Form kind={kind} />);
  fireEvent.press(screen.getByTestId('venue-smart-camera-scan'));
  expect(
    screen.getByText('Point at the QR on the camera, its box or its settings page.'),
  ).toBeTruthy();
  act(() => mockScan?.({ data }));
}
const note = () => screen.getByTestId('venue-smart-camera-scan-note');

beforeEach(() => {
  mockScan = undefined;
  mockKeeps = false;
});

it('fills the address and channel, and puts the sign-in only into this phone’s fields', () => {
  mockKeeps = true;
  const logged = jest.spyOn(logs.mobileApp, 'warn').mockImplementation(() => undefined);
  scan(QR);
  expect(values()).toMatchObject({
    host: '192.168.1.20',
    port: '8554',
    path: '/Streaming/Channels/302',
    channel: '3',
    username: 'admin',
    password: 'Venue#2026',
  });
  expect(note()).toHaveTextContent(/The sign-in stays on this phone/);
  expect(screen.queryByTestId('venue-smart-camera-qr-scanner')).toBeNull();
  expect(logged).not.toHaveBeenCalled();
});

it('drops the sign-in in an app that keeps none, and says where to type it', () => {
  scan(QR, VenueCameraKind.Ip);
  expect(values()).toMatchObject({
    host: '192.168.1.20',
    channel: '',
    username: '',
    password: '',
  });
  expect(note()).toHaveTextContent(/on the phone that runs the camera/);
});

it('fills a plain address, clearing an older port and path', () => {
  scan('192.168.1.64', VenueCameraKind.Ip);
  expect(values()).toMatchObject({ host: '192.168.1.64', port: '', path: '', username: '' });
  expect(note()).toHaveTextContent('Filled in from the QR. Check it before you save.');
});

it('says a maker’s app code is no address, and leaves what was typed', () => {
  scan('ABCD-123456-EFGHI');
  expect(values()).toMatchObject({ host: '', port: '37777', path: '/old' });
  expect(note()).toHaveTextContent(/not an address on your network/);
});

it('goes back to typing without scanning', () => {
  renderWithProviders(<Form kind={VenueCameraKind.Ip} />);
  fireEvent.press(screen.getByTestId('venue-smart-camera-scan'));
  fireEvent.press(screen.getByTestId('venue-smart-camera-qr-type'));
  expect(screen.getByTestId('venue-smart-camera-scan')).toBeTruthy();
  expect(screen.queryByTestId('venue-smart-camera-scan-note')).toBeNull();
});
