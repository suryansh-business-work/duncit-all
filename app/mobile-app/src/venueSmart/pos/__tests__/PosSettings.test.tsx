import { act, fireEvent, screen, within } from '@testing-library/react-native';
import { logs } from '@duncit/logs';

import { renderWithProviders } from '@/utils/test-utils';

import {
  VsPosRemoveStaffDocument,
  VsPosSaveRegisterDocument,
  VsPosSaveStaffDocument,
  VsPosSetPinDocument,
} from '../mutations';
import { PosSettingsScreen } from '../PosSettingsScreen';
import { VsPosRegistersDocument, VsPosStaffDocument } from '../queries';
import { CASHIER, CHEF, MANAGER, REGISTER, refusal, serveFrom } from '../__fixtures__/pos';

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

const LOCKED = { ...CASHIER, id: 'st4', name: 'Nisha', pin_locked_until: '2026-12-17T11:00:00Z' };
const GONE = { ...CASHIER, id: 'st5', name: 'Old hand', active: false };
const SHIFT_OPEN = { ...REGISTER, id: 'reg2', name: 'Bar', location: '', open_shift_id: 'sh1' };
const OFF = { ...REGISTER, id: 'reg3', name: 'Old till', active: false };

let answers: Map<unknown, unknown>;
let warn: jest.SpyInstance;

beforeEach(() => {
  mockRequest.mockReset();
  answers = new Map<unknown, unknown>([
    [VsPosRegistersDocument, { venueRegisters: [REGISTER, SHIFT_OPEN, OFF] }],
    [VsPosStaffDocument, { venueStaffMembers: [MANAGER, CHEF, LOCKED, GONE] }],
  ]);
  mockRequest.mockImplementation(serveFrom(answers));
  warn = jest.spyOn(logs.mobileApp, 'warn').mockImplementation(() => undefined);
});

afterEach(() => warn.mockRestore());

const sent = (doc: unknown) =>
  mockRequest.mock.calls.filter(([call]) => call === doc).map(([, vars]) => vars);
const reads = (doc: unknown) => sent(doc).length;
const open = async () => {
  renderWithProviders(<PosSettingsScreen />);
  await screen.findByTestId('pos-settings-register-reg1');
};
const openStaff = async () => {
  await open();
  fireEvent.press(screen.getByTestId('pos-settings-section-staff'));
  await screen.findByTestId('pos-settings-staff-st1');
};

describe('POS settings: tills', () => {
  it('lists each till with where it is and whether it is ready, open or off', async () => {
    await open();
    const front = screen.getByTestId('pos-settings-register-reg1');
    expect(within(front).getByText('By the door')).toBeTruthy();
    expect(within(front).getByText('Ready')).toBeTruthy();
    expect(
      within(screen.getByTestId('pos-settings-register-reg2')).getByText('Shift open'),
    ).toBeTruthy();
    expect(within(screen.getByTestId('pos-settings-register-reg3')).getByText('Off')).toBeTruthy();
    expect(screen.queryByTestId('pos-settings-no-register')).toBeNull();
  });

  it('says when there is no till, and when the tills did not load', async () => {
    answers.set(VsPosRegistersDocument, { venueRegisters: [] });
    const view = renderWithProviders(<PosSettingsScreen />);
    expect(await screen.findByTestId('pos-settings-no-register')).toBeTruthy();
    view.unmount();
    answers.set(VsPosRegistersDocument, new Error('offline'));
    renderWithProviders(<PosSettingsScreen />);
    expect(await screen.findByTestId('pos-settings-registers-failed')).toBeTruthy();
  });

  it('adds a till with a name, a place and the manager PIN switched off, then reads the list again', async () => {
    answers.set(VsPosSaveRegisterDocument, { saveVenueRegister: REGISTER });
    await open();
    fireEvent.press(screen.getByTestId('pos-settings-add-register'));
    expect(within(screen.getByTestId('pos-register-form')).getByText('Add a till')).toBeTruthy();
    expect(screen.queryByTestId('pos-register-active')).toBeNull();
    await act(async () => fireEvent.press(screen.getByTestId('pos-register-form-confirm')));
    expect(screen.getByText('Give the till a name')).toBeTruthy();
    fireEvent.changeText(screen.getByTestId('field-name'), ' Bar ');
    fireEvent.changeText(screen.getByTestId('field-location'), 'Back room');
    fireEvent(screen.getByTestId('pos-register-approval-switch'), 'valueChange', false);
    await act(async () => fireEvent.press(screen.getByTestId('pos-register-form-confirm')));
    expect(sent(VsPosSaveRegisterDocument)).toEqual([
      {
        venue_id: 'v1',
        input: {
          name: 'Bar',
          location: 'Back room',
          active: true,
          settings: {
            manager_approval: false,
            barcode_scanner: false,
            print_receipt_after_payment: false,
            receipt_printer: null,
            card_terminal: null,
          },
        },
      },
    ]);
    expect(screen.queryByTestId('pos-register-form')).toBeNull();
    expect(reads(VsPosRegistersDocument)).toBe(2);
  });

  it('switches a till off and shows why a save was refused', async () => {
    answers.set(VsPosSaveRegisterDocument, refusal('POS_SHIFT_REQUIRED', 'Close its shift first.'));
    await open();
    fireEvent.press(screen.getByLabelText('Change Front counter'));
    expect(screen.getByText('Change till')).toBeTruthy();
    expect(screen.getByTestId('field-name').props.value).toBe('Front counter');
    fireEvent(screen.getByTestId('pos-register-active-switch'), 'valueChange', false);
    await act(async () => fireEvent.press(screen.getByTestId('pos-register-form-confirm')));
    expect(sent(VsPosSaveRegisterDocument)[0]).toMatchObject({
      input: { register_id: 'reg1', active: false },
    });
    expect(screen.getByTestId('pos-register-form-error')).toHaveTextContent(
      'Close its shift first.',
    );
    fireEvent.press(screen.getByTestId('pos-register-form-close'));
    expect(screen.queryByTestId('pos-register-form')).toBeNull();
  });
});

describe('POS settings: staff', () => {
  it('lists each person with their role and PIN state', async () => {
    await openStaff();
    expect(within(screen.getByTestId('pos-settings-staff-st1')).getByText('Manager')).toBeTruthy();
    expect(within(screen.getByTestId('pos-settings-staff-st1')).getByText('PIN set')).toBeTruthy();
    expect(
      within(screen.getByTestId('pos-settings-staff-st3')).getByText('No PIN yet'),
    ).toBeTruthy();
    expect(within(screen.getByTestId('pos-settings-staff-st4')).getByText('Locked')).toBeTruthy();
    expect(
      within(screen.getByTestId('pos-settings-staff-st5')).getByText('Switched off'),
    ).toBeTruthy();
  });

  it('draws no card for a venue with nobody yet, and still offers to add someone', async () => {
    answers.set(VsPosStaffDocument, { venueStaffMembers: [] });
    renderWithProviders(<PosSettingsScreen />);
    fireEvent.press(await screen.findByTestId('pos-settings-section-staff'));
    expect(await screen.findByTestId('pos-settings-add-staff')).toBeTruthy();
    expect(screen.queryByLabelText(/^Change /)).toBeNull();
  });

  it('says when the staff did not load', async () => {
    answers.set(VsPosStaffDocument, new Error('offline'));
    renderWithProviders(<PosSettingsScreen />);
    fireEvent.press(await screen.findByTestId('pos-settings-section-staff'));
    expect(await screen.findByTestId('pos-settings-staff-failed')).toBeTruthy();
  });

  it('adds a person with a name and a role', async () => {
    answers.set(VsPosSaveStaffDocument, { saveVenueStaffMember: CHEF });
    await openStaff();
    fireEvent.press(screen.getByTestId('pos-settings-add-staff'));
    expect(within(screen.getByTestId('pos-staff-form')).getByText('Add a person')).toBeTruthy();
    expect(screen.getByTestId('pos-staff-role-CASHIER').props['aria-checked']).toBe(true);
    expect(screen.queryByTestId('pos-staff-pin')).toBeNull();
    await act(async () => fireEvent.press(screen.getByTestId('pos-staff-form-confirm')));
    expect(screen.getByText('Enter their name')).toBeTruthy();
    fireEvent.changeText(screen.getByTestId('field-name'), ' Kabir ');
    fireEvent.press(screen.getByTestId('pos-staff-role-CHEF'));
    await act(async () => fireEvent.press(screen.getByTestId('pos-staff-form-confirm')));
    expect(sent(VsPosSaveStaffDocument)).toEqual([
      { venue_id: 'v1', input: { name: 'Kabir', role: 'CHEF' } },
    ]);
    expect(screen.queryByTestId('pos-staff-form')).toBeNull();
    expect(reads(VsPosStaffDocument)).toBe(2);
  });

  it('changes a person and shows why a save was refused', async () => {
    answers.set(VsPosSaveStaffDocument, refusal('POS_CONFLICT', 'Someone changed them already.'));
    await openStaff();
    fireEvent.press(screen.getByLabelText('Change Meera'));
    fireEvent.press(screen.getByTestId('pos-staff-role-CASHIER'));
    await act(async () => fireEvent.press(screen.getByTestId('pos-staff-form-confirm')));
    expect(sent(VsPosSaveStaffDocument)).toEqual([
      { venue_id: 'v1', input: { staff_id: 'st1', name: 'Meera', role: 'CASHIER' } },
    ]);
    expect(screen.getByTestId('pos-staff-form-error')).toHaveTextContent(
      'Someone changed them already.',
    );
    fireEvent.press(screen.getByTestId('pos-staff-form-close'));
    expect(screen.queryByTestId('pos-staff-form')).toBeNull();
  });

  it('sets a PIN typed twice, and never logs it', async () => {
    answers.set(VsPosSetPinDocument, refusal('INTERNAL', 'Could not save.'));
    await openStaff();
    fireEvent.press(screen.getByTestId('pos-settings-staff-st3'));
    expect(screen.getByLabelText('Set PIN')).toBeTruthy();
    fireEvent.press(screen.getByTestId('pos-staff-pin'));
    expect(screen.queryByTestId('pos-staff-form')).toBeNull();
    expect(screen.getByText('PIN for Kabir')).toBeTruthy();
    fireEvent.changeText(screen.getByTestId('field-pin'), '12');
    fireEvent.changeText(screen.getByTestId('field-again'), '13');
    await act(async () => fireEvent.press(screen.getByTestId('pos-pin-confirm')));
    expect(screen.getByText('Use 4 to 6 digits')).toBeTruthy();
    fireEvent.changeText(screen.getByTestId('field-pin'), '2468');
    fireEvent.changeText(screen.getByTestId('field-again'), '2469');
    await act(async () => fireEvent.press(screen.getByTestId('pos-pin-confirm')));
    expect(screen.getByText('The two PINs are not the same')).toBeTruthy();
    fireEvent.changeText(screen.getByTestId('field-again'), '2468');
    await act(async () => fireEvent.press(screen.getByTestId('pos-pin-confirm')));
    expect(screen.getByTestId('pos-pin-error')).toHaveTextContent('Could not save.');
    expect(JSON.stringify(warn.mock.calls)).not.toContain('2468');

    answers.set(VsPosSetPinDocument, { setVenueStaffPin: { ...CHEF, pin_set: true } });
    await act(async () => fireEvent.press(screen.getByTestId('pos-pin-confirm')));
    expect(sent(VsPosSetPinDocument)[1]).toEqual({
      venue_id: 'v1',
      input: { staff_id: 'st3', pin: '2468' },
    });
    expect(screen.queryByTestId('pos-pin')).toBeNull();
    expect(reads(VsPosStaffDocument)).toBe(2);
  });

  it('offers Change PIN for someone with one, and closes the PIN sheet without saving', async () => {
    await openStaff();
    fireEvent.press(screen.getByTestId('pos-settings-staff-st1'));
    expect(screen.getByLabelText('Change PIN')).toBeTruthy();
    fireEvent.press(screen.getByTestId('pos-staff-pin'));
    fireEvent.press(screen.getByTestId('pos-pin-close'));
    expect(screen.queryByTestId('pos-pin')).toBeNull();
    expect(sent(VsPosSetPinDocument)).toHaveLength(0);
  });

  it('switches a person off only after a confirm', async () => {
    answers.set(VsPosRemoveStaffDocument, { removeVenueStaffMember: { ...CHEF, active: false } });
    await openStaff();
    fireEvent.press(screen.getByTestId('pos-settings-staff-st3'));
    fireEvent.press(screen.getByTestId('pos-staff-remove'));
    expect(screen.getByText('Switch off Kabir?')).toBeTruthy();
    fireEvent.press(screen.getByTestId('pos-staff-remove-confirm-cancel'));
    expect(screen.getByTestId('pos-staff-form')).toBeTruthy();
    expect(sent(VsPosRemoveStaffDocument)).toHaveLength(0);

    fireEvent.press(screen.getByTestId('pos-staff-remove'));
    await act(async () => fireEvent.press(screen.getByTestId('pos-staff-remove-confirm-confirm')));
    expect(sent(VsPosRemoveStaffDocument)).toEqual([{ venue_id: 'v1', staff_id: 'st3' }]);
    expect(screen.queryByTestId('pos-staff-form')).toBeNull();
    expect(reads(VsPosStaffDocument)).toBe(2);
  });

  it('offers no switch-off for someone already off', async () => {
    await openStaff();
    fireEvent.press(screen.getByTestId('pos-settings-staff-st5'));
    expect(screen.getByTestId('pos-staff-pin')).toBeTruthy();
    expect(screen.queryByTestId('pos-staff-remove')).toBeNull();
  });
});
