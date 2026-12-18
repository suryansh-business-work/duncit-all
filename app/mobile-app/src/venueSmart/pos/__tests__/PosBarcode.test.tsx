import { act, fireEvent, screen } from '@testing-library/react-native';
import { logs } from '@duncit/logs';

import { renderWithProviders } from '@/utils/test-utils';

import { BarcodeAdd } from '../BarcodeAdd';
import { VsPosRegistersDocument } from '../queries';
import { CHAI, LATTE, REGISTER, serveFrom, SOLD_OUT } from '../__fixtures__/pos';

const mockRequest = jest.fn();
jest.mock('@/services/graphql.client', () => ({
  graphqlRequest: (...args: unknown[]) => mockRequest(...args),
}));
type CameraProps = {
  testID?: string;
  barcodeScannerSettings?: { barcodeTypes: string[] };
  onBarcodeScanned?: (result: { data: string }) => void;
};
let mockCamera: CameraProps = {};
jest.mock('expo-camera', () => {
  const { View } = jest.requireActual('react-native');
  return {
    useCameraPermissions: () => [{ granted: true, canAskAgain: true }, jest.fn()],
    CameraView: (props: CameraProps) => {
      mockCamera = props;
      return <View testID={props.testID} />;
    },
  };
});

const COLA = { ...CHAI, id: 'cola', name: 'Cola', barcode: '8901234567890' };
const BEANS = { ...LATTE, id: 'beans', name: 'Filter coffee', barcode: 'SHELF-9' };
const CRISPS = { ...SOLD_OUT, id: 'crisps', name: 'Crisps', barcode: '111' };
const CAKE = { ...CHAI, id: 'cake', name: 'Cake', barcode: '222', available: false };
const ON = { ...REGISTER, settings: { ...REGISTER.settings, barcode_scanner: true } };

const onPick = jest.fn();
let warn: jest.SpyInstance;
let answers: Map<unknown, unknown>;

beforeEach(() => {
  onPick.mockReset();
  mockRequest.mockReset();
  answers = new Map<unknown, unknown>([[VsPosRegistersDocument, { venueRegisters: [ON] }]]);
  mockRequest.mockImplementation(serveFrom(answers));
  warn = jest.spyOn(logs.mobileApp, 'warn').mockImplementation(() => undefined);
});

afterEach(() => warn.mockRestore());

const show = (registerId = 'reg1') =>
  renderWithProviders(
    <BarcodeAdd
      venueId="v1"
      registerId={registerId}
      dishes={[COLA, BEANS, CRISPS, CAKE]}
      onPick={onPick}
    />,
  );
const open = async () => {
  show();
  return screen.findByTestId('field-code');
};
const type = async (code: string) => {
  fireEvent.changeText(screen.getByTestId('field-code'), code);
  await act(async () => fireEvent.press(screen.getByTestId('pos-barcode-add')));
};
const result = () => screen.getByTestId('pos-barcode-result');

describe('Adding a dish by its barcode', () => {
  it('shows nothing while the till’s scanner is off, the till is not found or its settings did not load', async () => {
    answers.set(VsPosRegistersDocument, { venueRegisters: [REGISTER] });
    show();
    await act(async () => undefined);
    expect(screen.queryByTestId('pos-barcode')).toBeNull();
    show('elsewhere');
    await act(async () => undefined);
    expect(screen.queryByTestId('pos-barcode')).toBeNull();
    answers.set(VsPosRegistersDocument, new Error('offline'));
    show();
    await act(async () => undefined);
    expect(screen.queryByTestId('pos-barcode')).toBeNull();
    expect(warn).toHaveBeenCalledWith('venue-smart-pos', 'scannerSetting', expect.anything());
  });

  it('adds the dish a Bluetooth scanner typed and entered, and is ready for the next', async () => {
    const field = await open();
    fireEvent.changeText(field, ' 8901234567890 ');
    await act(async () => fireEvent(field, 'submitEditing'));
    expect(onPick.mock.calls).toEqual([[COLA]]);
    expect(result()).toHaveTextContent('Cola added.');
    expect(screen.getByTestId('field-code').props.value).toBe('');
  });

  it('opens a dish with choices without saying it was added yet', async () => {
    await open();
    await type('shelf-9');
    expect(onPick).toHaveBeenCalledWith(BEANS);
    expect(screen.queryByTestId('pos-barcode-result')).toBeNull();
  });

  it('says when the code is blank, unknown, or of a dish that is not on sale, and adds nothing', async () => {
    await open();
    await type('  ');
    expect(await screen.findByText('Scan or type a barcode first.')).toBeTruthy();
    await type('999');
    expect(result()).toHaveTextContent('No dish has the barcode 999. Add it in your food menu.');
    await type('111');
    expect(result()).toHaveTextContent('Crisps is sold out.');
    await type('222');
    expect(result()).toHaveTextContent('Cake is sold out.');
    expect(onPick).not.toHaveBeenCalled();
  });

  it('scans a pack with the camera, then goes back to the field', async () => {
    await open();
    fireEvent.press(screen.getByTestId('pos-barcode-scan'));
    expect(screen.queryByTestId('field-code')).toBeNull();
    expect(mockCamera.barcodeScannerSettings?.barcodeTypes).toEqual(
      expect.arrayContaining(['ean13', 'upc_a', 'code128']),
    );
    await act(async () => mockCamera.onBarcodeScanned?.({ data: '8901234567890' }));
    expect(onPick).toHaveBeenCalledWith(COLA);
    expect(screen.queryByTestId('pos-barcode-camera-scanner')).toBeNull();
    expect(screen.getByTestId('field-code')).toBeTruthy();
  });

  it('lets you type instead of scanning', async () => {
    await open();
    fireEvent.press(screen.getByTestId('pos-barcode-scan'));
    fireEvent.press(screen.getByTestId('pos-barcode-camera-type'));
    expect(screen.getByTestId('field-code')).toBeTruthy();
    expect(onPick).not.toHaveBeenCalled();
  });
});
