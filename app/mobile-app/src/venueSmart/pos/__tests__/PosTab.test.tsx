import { Animated } from 'react-native';
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react-native';
import { motion } from '@duncit/auth-tokens';
import { logs } from '@duncit/logs';
import { VENUE_SMART_FLAGS } from '@duncit/utils';

import {
  VenuePosOrderStatus,
  VenuePosOrderType,
  VenueTableStatus,
} from '@/generated/graphql/graphql';
import { renderWithProviders } from '@/utils/test-utils';

import { VsPosOpenShiftDocument } from '../mutations';
import { VenueSmartPosScreen } from '../../shared/VenueSmartEntryScreens';
import {
  VsPosBillsDocument,
  VsPosRegistersDocument,
  VsPosStaffDocument,
  VsPosTablesDocument,
} from '../queries';
import { CHEF, opIdsOf, REGISTER, refusal, serveFrom, STAFF, TABLE } from '../__fixtures__/pos';

const mockRequest = jest.fn();
jest.mock('@/services/graphql.client', () => ({
  graphqlRequest: (...args: unknown[]) => mockRequest(...args),
}));
let mockFlags: { key: string; enabled: boolean }[] | undefined;
jest.mock('@/hooks/useFeatureFlag', () => ({ usePublicFeatureFlags: () => mockFlags }));
let mockVenues: { venueId: string | null; isLoading: boolean; error: string | null };
const mockUseMyVenues = jest.fn(() => mockVenues);
jest.mock('@/hooks/useMyVenues', () => ({ useMyVenues: () => mockUseMyVenues() }));
const mockNav = {
  navigate: jest.fn(),
  replace: jest.fn(),
  goBack: jest.fn(),
  canGoBack: () => true,
};
let mockFocused = true;
jest.mock('@react-navigation/native', () => ({
  ...jest.requireActual('@react-navigation/native'),
  useNavigation: () => mockNav,
  useIsFocused: () => mockFocused,
}));
let mockUuid = 0;
jest.mock('expo-crypto', () => ({ randomUUID: () => `op-${++mockUuid}` }));

const on = (...keys: string[]) => keys.map((key) => ({ key, enabled: true }));
const OPEN_REGISTER = { ...REGISTER, open_shift_id: 'sh1' };
const BAR = { ...REGISTER, id: 'reg2', name: 'Bar' };
const OFF_REGISTER = { ...REGISTER, id: 'reg3', name: 'Old till', active: false };
const OPEN_BILL = {
  id: 'o1',
  order_no: '#033',
  type: VenuePosOrderType.DineIn,
  table_label: 'Table 2',
  status: VenuePosOrderStatus.Open,
  total_paise: 35_700,
  due_paise: 35_700,
  created_at: '2026-12-17T09:30:00Z',
};
const PART_PAID = {
  ...OPEN_BILL,
  id: 'o2',
  order_no: '#034',
  table_label: null,
  due_paise: 15_700,
};
const bills = (
  items: object[],
  counts = { open: 2, held: 1, paid: 7, void: 3 },
  total = items.length,
) => ({
  venuePosOrders: { items, counts, total },
});

let answers: Map<unknown, unknown>;
let warn: jest.SpyInstance;

beforeEach(() => {
  mockRequest.mockReset();
  answers = new Map();
  mockRequest.mockImplementation(serveFrom(answers));
  warn = jest.spyOn(logs.mobileApp, 'warn').mockImplementation(() => undefined);
  mockFlags = on(VENUE_SMART_FLAGS.POS);
  mockVenues = { venueId: 'v1', isLoading: false, error: null };
  mockUseMyVenues.mockClear();
  mockNav.navigate.mockClear();
  mockFocused = true;
});

afterEach(() => warn.mockRestore());

const callsTo = (doc: unknown) => mockRequest.mock.calls.filter(([sent]) => sent === doc);

describe('POS tab: states', () => {
  it('waits for the venue, says when there is none, and retries a failed venue list', () => {
    mockVenues = { venueId: null, isLoading: true, error: null };
    const view = renderWithProviders(<VenueSmartPosScreen />);
    expect(screen.getByTestId('pos-venue-loading')).toBeTruthy();
    mockVenues = { venueId: null, isLoading: false, error: null };
    view.rerender(<VenueSmartPosScreen />);
    expect(screen.getByText('No venue yet')).toBeTruthy();
    mockVenues = { venueId: null, isLoading: false, error: 'offline' };
    view.rerender(<VenueSmartPosScreen />);
    expect(screen.getByTestId('pos-venue-failed')).toBeTruthy();
    const before = mockUseMyVenues.mock.calls.length;
    mockVenues = { venueId: 'v1', isLoading: false, error: null };
    fireEvent.press(screen.getByTestId('pos-venue-retry'));
    expect(mockUseMyVenues.mock.calls.length).toBeGreaterThan(before);
    expect(screen.queryByTestId('pos-venue-failed')).toBeNull();
    expect(mockRequest).toHaveBeenCalledWith(
      VsPosRegistersDocument,
      { venue_id: 'v1' },
      { auth: true },
    );
  });

  it('shows the switched-off note when the server says POS is off, and logs nothing', async () => {
    answers.set(VsPosRegistersDocument, refusal('FEATURE_DISABLED'));
    renderWithProviders(<VenueSmartPosScreen />);
    expect(await screen.findByText('This is switched off')).toBeTruthy();
    expect(warn).not.toHaveBeenCalled();
  });

  it('says the tills did not load, logs the code only, and loads them on Retry', async () => {
    answers.set(VsPosRegistersDocument, refusal('INTERNAL', 'Database down'));
    renderWithProviders(<VenueSmartPosScreen />);
    expect(await screen.findByTestId('pos-registers-failed')).toBeTruthy();
    expect(warn).toHaveBeenCalledWith('venue-smart-pos', 'registers', { code: 'INTERNAL' });
    answers.set(VsPosRegistersDocument, { venueRegisters: [OFF_REGISTER] });
    await act(async () => fireEvent.press(screen.getByTestId('pos-registers-retry')));
    expect(await screen.findByTestId('pos-no-register')).toBeTruthy();
  });

  it('sends a venue with no till in use to POS settings', async () => {
    answers.set(VsPosRegistersDocument, { venueRegisters: [OFF_REGISTER] });
    renderWithProviders(<VenueSmartPosScreen />);
    fireEvent.press(await screen.findByTestId('pos-open-settings'));
    expect(mockNav.navigate).toHaveBeenCalledWith('VenueSmartPosSettings');
  });

  it('reads the tills again when the tab comes back into view, not on the first view', async () => {
    answers.set(VsPosRegistersDocument, { venueRegisters: [REGISTER] });
    const view = renderWithProviders(<VenueSmartPosScreen />);
    await screen.findByTestId('pos-open-shift');
    expect(callsTo(VsPosRegistersDocument)).toHaveLength(1);
    mockFocused = false;
    view.rerender(<VenueSmartPosScreen />);
    mockFocused = true;
    await act(async () => view.rerender(<VenueSmartPosScreen />));
    expect(callsTo(VsPosRegistersDocument)).toHaveLength(2);
  });
});

describe('POS tab: opening the till', () => {
  const openCalls = () => callsTo(VsPosOpenShiftDocument).map(([, vars]) => vars);

  it('opens the till with the counted cash, then shows the open shift', async () => {
    answers.set(VsPosRegistersDocument, { venueRegisters: [REGISTER] });
    answers.set(VsPosOpenShiftDocument, () => {
      answers.set(VsPosRegistersDocument, { venueRegisters: [OPEN_REGISTER] });
      answers.set(VsPosBillsDocument, bills([]));
      return { openVenueShift: { id: 'sh1' } };
    });
    renderWithProviders(<VenueSmartPosScreen />);
    expect(await screen.findByText('Open Front counter to take orders.')).toBeTruthy();
    fireEvent.changeText(screen.getByTestId('field-cash'), '1000');
    await act(async () => fireEvent.press(screen.getByTestId('pos-open-shift-submit')));
    expect(openCalls()).toEqual([
      {
        input: {
          register_id: 'reg1',
          client_op_id: expect.any(String),
          opening_cash_paise: 100_000,
          cashier: null,
        },
      },
    ]);
    expect(await screen.findByText('Shift open · Front counter')).toBeTruthy();
  });

  it('leaves the opening cash to the server when nothing is typed', async () => {
    answers.set(VsPosRegistersDocument, { venueRegisters: [REGISTER] });
    answers.set(VsPosOpenShiftDocument, { openVenueShift: { id: 'sh1' } });
    renderWithProviders(<VenueSmartPosScreen />);
    await screen.findByTestId('pos-open-shift');
    await act(async () => fireEvent.press(screen.getByTestId('pos-open-shift-submit')));
    expect(openCalls()[0]).toMatchObject({ input: { opening_cash_paise: null } });
  });

  it('shows the server sentence when it refuses, and retries with the same op id', async () => {
    answers.set(VsPosRegistersDocument, { venueRegisters: [REGISTER] });
    answers.set(
      VsPosOpenShiftDocument,
      refusal('POS_SHIFT_ALREADY_OPEN', 'A shift is already open on this till.'),
    );
    renderWithProviders(<VenueSmartPosScreen />);
    await screen.findByTestId('pos-open-shift');
    await act(async () => fireEvent.press(screen.getByTestId('pos-open-shift-submit')));
    expect(screen.getByTestId('pos-open-shift-error')).toHaveTextContent(
      'A shift is already open on this till.',
    );
    expect(warn).toHaveBeenCalledWith('venue-smart-pos', 'openShift', {
      code: 'POS_SHIFT_ALREADY_OPEN',
      action: 'open',
    });
    await act(async () => fireEvent.press(screen.getByTestId('pos-open-shift-submit')));
    const ids = opIdsOf(openCalls());
    expect(ids).toHaveLength(2);
    expect(new Set(ids).size).toBe(1);
  });

  it('asks a cashier or manager for their PIN when the server wants one, and never logs the PIN', async () => {
    answers.set(VsPosRegistersDocument, { venueRegisters: [REGISTER] });
    answers.set(VsPosStaffDocument, STAFF);
    answers.set(VsPosOpenShiftDocument, refusal('POS_APPROVAL_REQUIRED', 'A PIN is needed.'));
    renderWithProviders(<VenueSmartPosScreen />);
    await screen.findByTestId('pos-open-shift');
    await act(async () => fireEvent.press(screen.getByTestId('pos-open-shift-submit')));
    expect(await screen.findByTestId('pos-approval-person')).toBeTruthy();
    expect(screen.getByTestId('pos-approval-person-st1')).toBeTruthy();
    expect(screen.getByTestId('pos-approval-person-st2')).toBeTruthy();
    expect(screen.queryByTestId(`pos-approval-person-${CHEF.id}`)).toBeNull();
    expect(screen.queryByTestId('pos-open-shift-error')).toBeNull();

    await act(async () => fireEvent.press(screen.getByTestId('pos-approval-submit')));
    expect(screen.getByTestId('pos-approval-person-error')).toHaveTextContent(
      'Choose who is approving',
    );
    expect(screen.getByText('Use 4 to 6 digits')).toBeTruthy();

    answers.set(VsPosOpenShiftDocument, refusal('POS_PIN_INVALID', 'That PIN is not right.'));
    fireEvent.press(screen.getByTestId('pos-approval-person-st2'));
    expect(screen.getByTestId('pos-approval-person-st2').props['aria-checked']).toBe(true);
    fireEvent.changeText(screen.getByTestId('field-pin'), '9999');
    await act(async () => fireEvent.press(screen.getByTestId('pos-approval-submit')));
    expect(screen.getByTestId('pos-approval-error')).toHaveTextContent('That PIN is not right.');

    answers.set(VsPosOpenShiftDocument, { openVenueShift: { id: 'sh1' } });
    fireEvent.changeText(screen.getByTestId('field-pin'), '1234');
    await act(async () => fireEvent.press(screen.getByTestId('pos-approval-submit')));
    const sent = openCalls() as { input: { client_op_id: string; cashier: unknown } }[];
    expect(sent.map((vars) => vars.input.cashier)).toEqual([
      null,
      { staff_id: 'st2', pin: '9999' },
      { staff_id: 'st2', pin: '1234' },
    ]);
    expect(new Set(sent.map((vars) => vars.input.client_op_id)).size).toBe(1);
    expect(screen.queryByTestId('pos-approval-person')).toBeNull();
    expect(JSON.stringify(warn.mock.calls)).not.toMatch(/9999|1234/);
  });

  it('closes the PIN step on Close and drops the waiting write', async () => {
    answers.set(VsPosRegistersDocument, { venueRegisters: [REGISTER] });
    answers.set(VsPosStaffDocument, { venueStaffMembers: [CHEF] });
    answers.set(VsPosOpenShiftDocument, refusal('POS_APPROVAL_REQUIRED'));
    renderWithProviders(<VenueSmartPosScreen />);
    await screen.findByTestId('pos-open-shift');
    await act(async () => fireEvent.press(screen.getByTestId('pos-open-shift-submit')));
    expect(await screen.findByTestId('pos-approval-nobody')).toBeTruthy();
    fireEvent.press(screen.getByTestId('pos-approval-close'));
    expect(screen.queryByTestId('pos-approval-nobody')).toBeNull();
    expect(callsTo(VsPosOpenShiftDocument)).toHaveLength(1);
  });

  it('says when the people who can approve did not load', async () => {
    answers.set(VsPosRegistersDocument, { venueRegisters: [REGISTER] });
    answers.set(VsPosStaffDocument, new Error('offline'));
    answers.set(VsPosOpenShiftDocument, refusal('POS_APPROVAL_REQUIRED'));
    renderWithProviders(<VenueSmartPosScreen />);
    await screen.findByTestId('pos-open-shift');
    await act(async () => fireEvent.press(screen.getByTestId('pos-open-shift-submit')));
    expect(await screen.findByTestId('pos-approval-staff-failed')).toBeTruthy();
  });
});

describe('POS tab: an open till', () => {
  beforeEach(() => {
    answers.set(VsPosRegistersDocument, { venueRegisters: [BAR, OPEN_REGISTER, OFF_REGISTER] });
    answers.set(VsPosBillsDocument, (vars: { status: string }) =>
      vars.status === VenuePosOrderStatus.Open
        ? bills([OPEN_BILL, PART_PAID])
        : bills([], { open: 2, held: 0, paid: 7, void: 3 }),
    );
  });

  it('works the till with a shift open, and lets another till be picked', async () => {
    renderWithProviders(<VenueSmartPosScreen />);
    expect(await screen.findByText('Shift open · Front counter')).toBeTruthy();
    expect(screen.getByTestId('pos-register-reg1').props['aria-checked']).toBe(true);
    expect(screen.queryByTestId('pos-register-reg3')).toBeNull();
    fireEvent.press(screen.getByTestId('pos-register-reg2'));
    expect(screen.getByText('Open Bar to take orders.')).toBeTruthy();
  });

  it('lists the open bills, opens one, and switches to the held ones', async () => {
    renderWithProviders(<VenueSmartPosScreen />);
    expect(await screen.findByText('Open (2)')).toBeTruthy();
    expect(screen.getByText('On hold (1)')).toBeTruthy();
    expect(screen.getByText('#033 · Table 2')).toBeTruthy();
    expect(screen.getByText('Dine in')).toBeTruthy();
    expect(screen.getByText('₹157 still to pay')).toBeTruthy();
    fireEvent.press(screen.getByLabelText('Open bill #033 · Table 2'));
    expect(mockNav.navigate).toHaveBeenCalledWith('VenueSmartPosBill', { orderId: 'o1' });
    await act(async () => fireEvent.press(screen.getByTestId('pos-bills-tab-HELD')));
    expect(await screen.findByTestId('pos-bills-empty')).toBeTruthy();
    expect(mockRequest).toHaveBeenCalledWith(
      VsPosBillsDocument,
      { venue_id: 'v1', status: 'HELD', search: null, since: null, page_size: 100 },
      { auth: true },
    );
    expect(screen.queryByTestId('pos-bills-period')).toBeNull();
  });

  it('brings the bills in one after another', async () => {
    answers.set(VsPosBillsDocument, () => bills([OPEN_BILL, PART_PAID]));
    const timing = jest.spyOn(Animated, 'timing');
    renderWithProviders(<VenueSmartPosScreen />);
    await screen.findByTestId('pos-bill-o2');
    const delays = timing.mock.calls
      .map(([, config]) => config)
      .filter((config) => config.duration === motion.base && config.useNativeDriver)
      .map((config) => config.delay);
    expect(delays).toEqual(expect.arrayContaining([0, motion.stagger]));
    timing.mockRestore();
  });

  it('reaches an older paid bill by its period, with when it was rung up and nothing "still to pay"', async () => {
    const paid = { ...OPEN_BILL, id: 'o7', status: VenuePosOrderStatus.Paid, due_paise: 0 };
    answers.set(VsPosBillsDocument, (vars: { status: string; since: string | null }) =>
      vars.since ? bills([paid], undefined, 230) : bills([]),
    );
    renderWithProviders(<VenueSmartPosScreen />);
    expect(await screen.findByText('Paid (7)')).toBeTruthy();
    expect(screen.getByText('Cancelled (3)')).toBeTruthy();
    await act(async () => fireEvent.press(screen.getByTestId('pos-bills-tab-PAID')));
    expect(within(screen.getByTestId('pos-bills-empty')).getByText('No bills here')).toBeTruthy();
    expect(screen.getByTestId('pos-bills-period-TODAY').props['aria-checked']).toBe(true);

    await act(async () => fireEvent.press(screen.getByText('Last 7 days')));
    const asked = callsTo(VsPosBillsDocument).at(-1)?.[1] as { status: string; since: string };
    expect(asked.status).toBe('PAID');
    expect(Math.round((Date.now() - Date.parse(asked.since)) / 3_600_000)).toBe(7 * 24);
    const row = screen.getByTestId('pos-bill-o7');
    expect(row).toHaveTextContent(/Dine in · .*2026/);
    expect(screen.queryByText(/still to pay/)).toBeNull();
    expect(screen.getByTestId('pos-bills-latest')).toHaveTextContent(
      'Showing the latest 1 of 230. Search to find an older one.',
    );
    fireEvent.press(row);
    expect(mockNav.navigate).toHaveBeenCalledWith('VenueSmartPosBill', { orderId: 'o7' });
  });

  it('finds a bill by its number or table, and says when nothing matches', async () => {
    answers.set(VsPosBillsDocument, (vars: { search: string | null }) =>
      bills(vars.search === '034' || !vars.search ? [PART_PAID] : []),
    );
    renderWithProviders(<VenueSmartPosScreen />);
    const box = await screen.findByTestId('pos-bills-search');
    expect(box.props.maxLength).toBe(40);
    expect(screen.getByLabelText('Find a bill')).toBeTruthy();
    fireEvent.changeText(box, ' 034 ');
    await waitFor(() =>
      expect(callsTo(VsPosBillsDocument).at(-1)?.[1]).toMatchObject({ search: '034' }),
    );
    expect(await screen.findByTestId('pos-bill-o2')).toBeTruthy();
    fireEvent.changeText(box, 'zzz');
    expect(await screen.findByText('No bill matches that search.')).toBeTruthy();
  });

  it('opens Close shift for this shift', async () => {
    renderWithProviders(<VenueSmartPosScreen />);
    fireEvent.press(await screen.findByTestId('pos-close-shift'));
    expect(mockNav.navigate).toHaveBeenCalledWith('VenueSmartPosCloseShift', { shiftId: 'sh1' });
  });

  it('starts a dine-in bill with no table picker while Tables is off', async () => {
    renderWithProviders(<VenueSmartPosScreen />);
    const newBill = await screen.findByTestId('pos-new-bill');
    expect(screen.UNSAFE_getByProps({ name: 'add', size: 22 })).toBeTruthy();
    fireEvent.press(newBill);
    expect(screen.getByTestId('pos-new-bill-type-DINE_IN').props['aria-checked']).toBe(true);
    expect(screen.queryByTestId('pos-table')).toBeNull();
    fireEvent.press(screen.getByTestId('pos-new-bill-start'));
    expect(mockNav.navigate).toHaveBeenCalledWith('VenueSmartPosOrder', {
      registerId: 'reg1',
      type: 'DINE_IN',
      guests: 1,
    });
    expect(callsTo(VsPosTablesDocument)).toHaveLength(0);
  });

  it('counts the guests dining in, from one, and starts again at one for the next bill', async () => {
    renderWithProviders(<VenueSmartPosScreen />);
    fireEvent.press(await screen.findByTestId('pos-new-bill'));
    expect(screen.getByLabelText('One less guest').props['aria-disabled']).toBe(true);
    fireEvent.press(screen.getByLabelText('One more guest'));
    fireEvent.press(screen.getByLabelText('One more guest'));
    expect(within(screen.getByTestId('pos-new-bill-guests')).getByText('3')).toBeTruthy();
    expect(screen.getByTestId('pos-new-bill-guests')).toHaveStyle({
      justifyContent: 'space-between',
    });
    fireEvent.press(screen.getByTestId('pos-new-bill-start'));
    expect(mockNav.navigate).toHaveBeenLastCalledWith('VenueSmartPosOrder', {
      registerId: 'reg1',
      type: 'DINE_IN',
      guests: 3,
    });
    fireEvent.press(screen.getByTestId('pos-new-bill'));
    expect(within(screen.getByTestId('pos-new-bill-guests')).getByText('1')).toBeTruthy();
    fireEvent.press(screen.getByTestId('pos-new-bill-type-TAKEAWAY'));
    expect(screen.queryByTestId('pos-new-bill-guests')).toBeNull();
  });

  it('puts a dine-in bill on the picked table, and a takeaway on none', async () => {
    mockFlags = on(VENUE_SMART_FLAGS.POS, VENUE_SMART_FLAGS.TABLES);
    const busy = { ...TABLE, id: 't2', floor: '', seats: 2, status: VenueTableStatus.InUse };
    const gone = { ...TABLE, id: 't3', active: false };
    answers.set(VsPosTablesDocument, { venueTables: { tables: [TABLE, busy, gone] } });
    renderWithProviders(<VenueSmartPosScreen />);
    fireEvent.press(await screen.findByTestId('pos-new-bill'));
    fireEvent.press(await screen.findByText('T2 · Ground · 4 seats · Free'));
    expect(screen.getByText('T2 · 2 seats · Occupied')).toBeTruthy();
    expect(screen.queryByTestId('pos-table-t3')).toBeNull();
    fireEvent.press(screen.getByTestId('pos-new-bill-start'));
    expect(mockNav.navigate).toHaveBeenLastCalledWith('VenueSmartPosOrder', {
      registerId: 'reg1',
      type: 'DINE_IN',
      guests: 1,
      tableId: 't1',
    });

    fireEvent.press(screen.getByTestId('pos-new-bill'));
    expect((await screen.findByTestId('pos-table-none')).props['aria-checked']).toBe(true);
    fireEvent.press(screen.getByTestId('pos-table-t1'));
    fireEvent.press(screen.getByTestId('pos-new-bill-type-TAKEAWAY'));
    expect(screen.queryByTestId('pos-table')).toBeNull();
    fireEvent.press(screen.getByTestId('pos-new-bill-start'));
    expect(mockNav.navigate).toHaveBeenLastCalledWith('VenueSmartPosOrder', {
      registerId: 'reg1',
      type: 'TAKEAWAY',
    });
  });

  it('says when the tables did not load, and closes the new bill sheet on Close', async () => {
    mockFlags = on(VENUE_SMART_FLAGS.POS, VENUE_SMART_FLAGS.TABLES);
    answers.set(VsPosTablesDocument, new Error('offline'));
    renderWithProviders(<VenueSmartPosScreen />);
    fireEvent.press(await screen.findByTestId('pos-new-bill'));
    expect(await screen.findByTestId('pos-tables-failed')).toBeTruthy();
    fireEvent.press(screen.getByTestId('pos-new-bill-dialog-close'));
    expect(screen.queryByTestId('pos-new-bill-start')).toBeNull();
  });
});
