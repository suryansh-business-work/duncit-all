import { act, fireEvent, screen } from '@testing-library/react-native';
import { logs } from '@duncit/logs';

import { VenuePrinterType } from '@/generated/graphql/graphql';
import { renderWithProviders } from '@/utils/test-utils';

import { VsPosSaveRegisterDocument } from '../mutations';
import { PosSettingsScreen } from '../PosSettingsScreen';
import { VsPosRegistersDocument, VsPosStaffDocument } from '../queries';
import { MANAGER, REGISTER, serveFrom } from '../__fixtures__/pos';

const mockRequest = jest.fn();
jest.mock('@/services/graphql.client', () => ({
  graphqlRequest: (...args: unknown[]) => mockRequest(...args),
}));
jest.mock('@/hooks/useFeatureFlag', () => ({
  usePublicFeatureFlags: () => [
    { key: jest.requireActual('@duncit/utils').VENUE_SMART_FLAGS.POS, enabled: true },
  ],
}));
jest.mock('@/hooks/useMyVenues', () => ({
  useMyVenues: () => ({ venueId: 'v1', isLoading: false, error: null }),
}));
jest.mock('@react-navigation/native', () => ({
  ...jest.requireActual('@react-navigation/native'),
  useNavigation: () => ({ navigate: jest.fn(), goBack: jest.fn(), canGoBack: () => true }),
  useIsFocused: () => true,
}));
let mockUuid = 0;
jest.mock('expo-crypto', () => ({ randomUUID: () => `op-${++mockUuid}` }));

/** A till already set up with a Bluetooth 80 mm printer and a paired card machine. */
const SET_UP = {
  ...REGISTER,
  settings: {
    manager_approval: true,
    barcode_scanner: true,
    print_receipt_after_payment: true,
    receipt_printer: { type: VenuePrinterType.Bluetooth, width: 80, name: 'Counter Epson' },
    card_terminal: { label: 'HDFC machine', paired: true },
  },
};

let answers: Map<unknown, unknown>;
let warn: jest.SpyInstance;

beforeEach(() => {
  mockRequest.mockReset();
  answers = new Map<unknown, unknown>([
    [VsPosRegistersDocument, { venueRegisters: [SET_UP] }],
    [VsPosStaffDocument, { venueStaffMembers: [MANAGER] }],
    [VsPosSaveRegisterDocument, { saveVenueRegister: SET_UP }],
  ]);
  mockRequest.mockImplementation(serveFrom(answers));
  warn = jest.spyOn(logs.mobileApp, 'warn').mockImplementation(() => undefined);
});

afterEach(() => warn.mockRestore());

const saved = () =>
  mockRequest.mock.calls
    .filter(([call]) => call === VsPosSaveRegisterDocument)
    .map(([, vars]) => vars);
const open = async () => {
  renderWithProviders(<PosSettingsScreen />);
  await screen.findByTestId('pos-settings-register-reg1');
};
const toggle = (testID: string, value: boolean) =>
  fireEvent(screen.getByTestId(`${testID}-switch`), 'valueChange', value);
const picked = (testID: string) => screen.getByTestId(testID).props['aria-checked'];

describe("A till's printer and card machine", () => {
  it('asks about the printer and card machine only once each is switched on, and saves them', async () => {
    await open();
    fireEvent.press(screen.getByTestId('pos-settings-add-register'));
    expect(screen.queryByTestId('pos-register-printer-type')).toBeNull();
    expect(screen.queryByTestId('field-terminalLabel')).toBeNull();
    fireEvent.changeText(screen.getByTestId('field-name'), 'Bar');

    toggle('pos-register-printer', true);
    expect(picked(`pos-register-printer-type-${VenuePrinterType.Bluetooth}`)).toBe(true);
    expect(picked('pos-register-printer-width-58')).toBe(true);
    expect(screen.getByText('80 mm')).toBeTruthy();
    fireEvent.press(screen.getByTestId(`pos-register-printer-type-${VenuePrinterType.Network}`));
    fireEvent.press(screen.getByTestId('pos-register-printer-width-80'));
    fireEvent.changeText(screen.getByTestId('field-printerName'), ' Kitchen printer ');
    toggle('pos-register-print-after', true);

    toggle('pos-register-scanner', true);
    toggle('pos-register-terminal', true);
    fireEvent.changeText(screen.getByTestId('field-terminalLabel'), ' Pine Labs ');
    toggle('pos-register-terminal-paired', true);

    await act(async () => fireEvent.press(screen.getByTestId('pos-register-form-confirm')));
    expect(saved()).toEqual([
      {
        venue_id: 'v1',
        input: {
          name: 'Bar',
          location: '',
          active: true,
          settings: {
            manager_approval: true,
            barcode_scanner: true,
            print_receipt_after_payment: true,
            receipt_printer: { type: VenuePrinterType.Network, width: 80, name: 'Kitchen printer' },
            card_terminal: { label: 'Pine Labs', paired: true },
          },
        },
      },
    ]);
  });

  it('starts from the saved printer and card machine, and clears the printer once switched off', async () => {
    await open();
    fireEvent.press(screen.getByLabelText('Change Front counter'));
    expect(picked(`pos-register-printer-type-${VenuePrinterType.Bluetooth}`)).toBe(true);
    expect(picked('pos-register-printer-width-80')).toBe(true);
    expect(screen.getByTestId('field-printerName').props.value).toBe('Counter Epson');
    expect(screen.getByTestId('field-terminalLabel').props.value).toBe('HDFC machine');

    expect(screen.getByTestId('pos-register-scanner-switch').props.value).toBe(true);
    toggle('pos-register-scanner', false);
    toggle('pos-register-printer', false);
    expect(screen.queryByTestId('field-printerName')).toBeNull();
    await act(async () => fireEvent.press(screen.getByTestId('pos-register-form-confirm')));
    expect(saved()[0]).toMatchObject({
      input: {
        register_id: 'reg1',
        settings: {
          manager_approval: true,
          barcode_scanner: false,
          print_receipt_after_payment: false,
          receipt_printer: null,
          card_terminal: { label: 'HDFC machine', paired: true },
        },
      },
    });
  });
});
