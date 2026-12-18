import { act, fireEvent, screen, waitFor, within } from '@testing-library/react-native';
import { logs } from '@duncit/logs';
import { VENUE_SMART_FLAGS } from '@duncit/utils';

import { VenuePosOrderType, VenueShiftStatus } from '@/generated/graphql/graphql';
import { renderWithProviders } from '@/utils/test-utils';

import { CloseShiftScreen } from '../CloseShiftScreen';
import { VsPosCloseShiftDocument } from '../mutations';
import { addSale, keepTill, type OfflineBox } from '../offline/offlineBox';
import { getOfflineBox, resetOfflineBoxes } from '../offline/offlineStore';
import { PosOfflineSaleScreen } from '../offline/PosOfflineSaleScreen';
import { VsPosSyncOfflineDocument } from '../posOps';
import {
  VsPosBillsDocument,
  VsPosMenuDocument,
  VsPosRegistersDocument,
  VsPosShiftDocument,
} from '../queries';
import { VenueSmartPosScreen } from '../../shared/VenueSmartEntryScreens';
import { MENU, REGISTER, refusal, serveFrom, SHIFT } from '../__fixtures__/pos';

const mockRequest = jest.fn();
jest.mock('@/services/graphql.client', () => ({
  graphqlRequest: (...args: unknown[]) => mockRequest(...args),
}));
let mockFlags: { key: string; enabled: boolean }[] | undefined;
jest.mock('@/hooks/useFeatureFlag', () => ({ usePublicFeatureFlags: () => mockFlags }));
jest.mock('@/hooks/useMyVenues', () => ({
  useMyVenues: () => ({ venueId: 'v1', isLoading: false, error: null }),
}));
let mockOffline = false;
jest.mock('@/hooks/useNetworkStatus', () => ({
  useNetworkStatus: () => ({ isOffline: mockOffline }),
}));
let mockParams: object = {};
const mockNav = {
  navigate: jest.fn(),
  popTo: jest.fn(),
  replace: jest.fn(),
  goBack: jest.fn(),
  canGoBack: () => true,
};
jest.mock('@react-navigation/native', () => ({
  ...jest.requireActual('@react-navigation/native'),
  useNavigation: () => mockNav,
  useRoute: () => ({ params: mockParams }),
  useIsFocused: () => true,
}));
let mockUuid = 0;
jest.mock('expo-crypto', () => ({ randomUUID: () => `op-${++mockUuid}` }));
const mockFiles = new Map<string, string>();
const mockFs = { failRead: false, failWrite: false };
jest.mock('expo-file-system/legacy', () => ({
  documentDirectory: 'file:///docs/',
  getInfoAsync: jest.fn(async (path: string) => {
    if (mockFs.failRead) throw new Error('disk busy');
    return { exists: mockFiles.has(path) };
  }),
  readAsStringAsync: jest.fn(async (path: string) => mockFiles.get(path)),
  writeAsStringAsync: jest.fn(async (path: string, text: string) => {
    if (mockFs.failWrite) throw new Error('disk full');
    mockFiles.set(path, text);
  }),
  deleteAsync: jest.fn(),
}));

const FILE = 'file:///docs/venue-smart-pos-offline-v1.json';
const TILL = { register_id: 'reg1', register_name: 'Front counter', menu: MENU.venuePosMenu };
const OPEN_REGISTER = { ...REGISTER, open_shift_id: 'sh1' };
const on = (...keys: string[]) => keys.map((key) => ({ key, enabled: true }));
const saved = () => JSON.parse(mockFiles.get(FILE) ?? 'null') as OfflineBox;
const SALE = {
  register_id: 'reg1',
  client_op_id: 'op-old',
  type: VenuePosOrderType.Takeaway,
  lines: [{ dish_id: 'd1', size: null, modifiers: [], note: null, qty: 1 }],
  amount_paise: 6_300,
  tendered_paise: 6_300,
  created_at: '2026-12-17T10:00:00.000Z',
};
/** A box saved on the phone before the screen opened. */
const keep = (box: OfflineBox) => mockFiles.set(FILE, JSON.stringify(box));
const tillBox = (): OfflineBox => keepTill({ till: null, seq: 0, sales: [], refused: [] }, TILL);

let answers: Map<unknown, unknown>;
let warn: jest.SpyInstance;
beforeEach(() => {
  resetOfflineBoxes();
  mockFiles.clear();
  mockFs.failRead = false;
  mockFs.failWrite = false;
  mockRequest.mockReset();
  answers = new Map();
  mockRequest.mockImplementation(serveFrom(answers));
  warn = jest.spyOn(logs.mobileApp, 'warn').mockImplementation(() => undefined);
  mockFlags = on(VENUE_SMART_FLAGS.POS, VENUE_SMART_FLAGS.POS_OFFLINE);
  mockOffline = false;
  mockParams = {};
  mockNav.navigate.mockClear();
  mockNav.popTo.mockClear();
});
afterEach(() => warn.mockRestore());

describe('POS home offline', () => {
  it('keeps the open till and its menu on the phone while online, and shows the till as usual', async () => {
    answers.set(VsPosRegistersDocument, { venueRegisters: [OPEN_REGISTER] });
    answers.set(VsPosBillsDocument, {
      venuePosOrders: { items: [], counts: { open: 0, held: 0 } },
    });
    answers.set(VsPosMenuDocument, MENU);
    renderWithProviders(<VenueSmartPosScreen />);
    expect(await screen.findByTestId('pos-new-bill')).toBeTruthy();
    await waitFor(() => expect(saved()?.till).toEqual(TILL));
    expect(screen.queryByTestId('pos-offline-note')).toBeNull();
  });

  it('takes cash only on an open till once the internet drops', async () => {
    answers.set(VsPosRegistersDocument, { venueRegisters: [OPEN_REGISTER] });
    mockOffline = true;
    renderWithProviders(<VenueSmartPosScreen />);
    expect(await screen.findByTestId('pos-offline')).toHaveTextContent('You are offline', {
      exact: false,
    });
    expect(screen.queryByTestId('pos-new-bill')).toBeNull();
    expect(mockRequest).not.toHaveBeenCalledWith(
      VsPosMenuDocument,
      expect.anything(),
      expect.anything(),
    );
  });

  it('rings up from the till kept on the phone when the tills cannot load offline', async () => {
    keep(tillBox());
    answers.set(VsPosRegistersDocument, new Error('Network request failed'));
    mockOffline = true;
    renderWithProviders(<VenueSmartPosScreen />);
    fireEvent.press(await screen.findByTestId('pos-offline-new-sale'));
    expect(screen.getByTestId('pos-new-bill-dialog')).toBeTruthy();
    expect(screen.queryByTestId('pos-tables-loading')).toBeNull();
    expect(screen.queryByTestId('pos-tables-failed')).toBeNull();
    fireEvent.press(screen.getByTestId(`pos-new-bill-type-${VenuePosOrderType.Takeaway}`));
    fireEvent.press(screen.getByTestId('pos-new-bill-start'));
    expect(mockNav.navigate).toHaveBeenCalledWith('VenueSmartPosOfflineSale', {
      registerId: 'reg1',
      type: VenuePosOrderType.Takeaway,
    });
  });

  it('says the tills did not load when no till is kept on the phone', async () => {
    answers.set(VsPosRegistersDocument, new Error('Network request failed'));
    mockOffline = true;
    renderWithProviders(<VenueSmartPosScreen />);
    expect(await screen.findByTestId('pos-registers-failed')).toBeTruthy();
    expect(screen.queryByTestId('pos-offline')).toBeNull();
  });

  it('counts the sales waiting to sync and says why a sync failed', async () => {
    keep(addSale(tillBox(), SALE).box);
    answers.set(VsPosRegistersDocument, { venueRegisters: [REGISTER] });
    answers.set(VsPosSyncOfflineDocument, refusal('INTERNAL', 'Server busy'));
    renderWithProviders(<VenueSmartPosScreen />);
    expect(await screen.findByTestId('pos-offline-waiting')).toHaveTextContent(
      'Sales waiting to sync: 1',
    );
    expect(await screen.findByTestId('pos-offline-problem')).toHaveTextContent('Server busy');
  });

  it('shows a sale the server would not take until it is seen', async () => {
    keep({ ...tillBox(), refused: [{ local_no: 'L03', message: 'A sale has at least one item' }] });
    answers.set(VsPosRegistersDocument, { venueRegisters: [REGISTER] });
    renderWithProviders(<VenueSmartPosScreen />);
    expect(await screen.findByTestId('pos-offline-refused-L03')).toHaveTextContent(
      'Sale L03 was not taken: A sale has at least one item',
    );
    expect(screen.queryByTestId('pos-offline-waiting')).toBeNull();
    await act(async () => fireEvent.press(screen.getByTestId('pos-offline-dismiss')));
    expect(screen.queryByTestId('pos-offline-note')).toBeNull();
    expect(saved().refused).toEqual([]);
  });
});

describe('A cash sale made offline', () => {
  beforeEach(() => {
    mockParams = { registerId: 'reg1', type: VenuePosOrderType.Takeaway };
  });

  it('rings up from the kept menu, takes cash, and saves the sale as L01 with the change', async () => {
    keep(tillBox());
    renderWithProviders(<PosOfflineSaleScreen />);
    expect(screen.getByTestId('pos-offline-sale-loading')).toBeTruthy();
    const take = await screen.findByTestId('pos-offline-take-cash');
    expect(take).toBeDisabled();
    fireEvent.press(screen.getByTestId('pos-menu-d1'));
    expect(take).toHaveTextContent('Take cash · 1 items · ₹63');
    fireEvent.press(take);
    fireEvent.press(screen.getByTestId('pos-cash-quick-100'));
    expect(within(screen.getByTestId('pos-cash-preview')).getByText('₹37')).toBeTruthy();
    await act(async () => fireEvent.press(screen.getByTestId('pos-offline-cash-confirm')));
    expect(screen.getByTestId('pos-offline-saved')).toHaveTextContent('Sale L01 saved', {
      exact: false,
    });
    expect(screen.getByTestId('pos-cash-change')).toHaveTextContent('₹37');
    expect(saved().sales).toEqual([
      {
        register_id: 'reg1',
        client_op_id: expect.any(String),
        local_no: 'L01',
        type: VenuePosOrderType.Takeaway,
        lines: [{ dish_id: 'd1', size: null, modifiers: [], note: null, qty: 1 }],
        amount_paise: 6_300,
        tendered_paise: 10_000,
        created_at: expect.any(String),
      },
    ]);
    fireEvent.press(screen.getByTestId('pos-offline-saved-confirm'));
    expect(mockNav.popTo).toHaveBeenCalledWith('VenueSmartPos');
  });

  it('says when the sale was not saved, and saving again keeps one sale', async () => {
    keep(tillBox());
    renderWithProviders(<PosOfflineSaleScreen />);
    fireEvent.press(await screen.findByTestId('pos-menu-d1'));
    fireEvent.press(screen.getByTestId('pos-offline-take-cash'));
    mockFs.failWrite = true;
    await act(async () => fireEvent.press(screen.getByTestId('pos-offline-cash-confirm')));
    expect(screen.getByTestId('pos-offline-cash-error')).toHaveTextContent(
      'This sale was not saved on the phone. Try again.',
    );
    expect(warn).toHaveBeenCalledWith('venue-smart-pos', 'offlineSave', { message: 'disk full' });
    mockFs.failWrite = false;
    await act(async () => fireEvent.press(screen.getByTestId('pos-offline-cash-confirm')));
    expect(screen.getByTestId('pos-offline-saved')).toBeTruthy();
    expect(screen.queryByTestId('pos-cash-change')).toBeNull();
    expect(saved().sales).toHaveLength(1);
    expect(getOfflineBox('v1').seq).toBe(1);
  });

  it('logs a save failure that is not an Error without its details', async () => {
    keep(tillBox());
    renderWithProviders(<PosOfflineSaleScreen />);
    fireEvent.press(await screen.findByTestId('pos-menu-d1'));
    fireEvent.press(screen.getByTestId('pos-offline-take-cash'));
    const write = jest.requireMock<{ writeAsStringAsync: jest.Mock }>('expo-file-system/legacy');
    write.writeAsStringAsync.mockRejectedValueOnce('locked');
    await act(async () => fireEvent.press(screen.getByTestId('pos-offline-cash-confirm')));
    expect(warn).toHaveBeenCalledWith('venue-smart-pos', 'offlineSave', { message: 'unknown' });
    fireEvent.press(screen.getByTestId('pos-offline-cash-close'));
    expect(screen.queryByTestId('pos-offline-cash')).toBeNull();
  });

  it('says the menu is not on the phone for a till it does not keep', async () => {
    keep(tillBox());
    mockParams = { registerId: 'reg2', type: VenuePosOrderType.Takeaway };
    renderWithProviders(<PosOfflineSaleScreen />);
    expect(await screen.findByTestId('pos-offline-no-menu')).toHaveTextContent(
      'The menu is not on this phone yet',
      { exact: false },
    );
  });

  it('says when the phone could not read its offline sales', async () => {
    mockFs.failRead = true;
    renderWithProviders(<PosOfflineSaleScreen />);
    expect(await screen.findByTestId('pos-offline-sale-failed')).toBeTruthy();
  });

  it('is switched off with the offline flag', () => {
    mockFlags = on(VENUE_SMART_FLAGS.POS);
    renderWithProviders(<PosOfflineSaleScreen />);
    expect(screen.getByTestId('venue-smart-off')).toBeTruthy();
  });
});

describe('Closing a shift with offline sales', () => {
  beforeEach(() => {
    mockParams = { shiftId: 'sh1' };
  });

  it('warns about sales not synced yet, reports them, and forgets the till once closed', async () => {
    keep(addSale(tillBox(), SALE).box);
    mockOffline = true;
    answers.set(VsPosShiftDocument, { venueShift: SHIFT });
    answers.set(VsPosCloseShiftDocument, {
      closeVenueShift: {
        ...SHIFT,
        status: VenueShiftStatus.Closed,
        difference_paise: 0,
        unsynced_offline_at_close: 1,
      },
    });
    renderWithProviders(<CloseShiftScreen />);
    expect(await screen.findByTestId('pos-close-unsynced')).toHaveTextContent(
      'Offline sales not synced yet: 1.',
      { exact: false },
    );
    fireEvent.changeText(screen.getByTestId('field-counted'), '1500');
    fireEvent.press(screen.getByTestId('pos-close-submit'));
    await act(async () => fireEvent.press(screen.getByTestId('pos-close-confirm-confirm')));
    const closes = mockRequest.mock.calls.filter(([doc]) => doc === VsPosCloseShiftDocument);
    expect(closes[0]?.[1]).toMatchObject({ input: { unsynced_offline_count: 1 } });
    expect(screen.getByTestId('pos-close-unsynced-at-close')).toHaveTextContent(
      'Offline sales not synced when this shift closed: 1',
    );
    await waitFor(() => expect(saved().till).toBeNull());
    expect(saved().sales).toHaveLength(1);
  });

  it('reads nothing from the phone while offline sales are off', async () => {
    mockFlags = on(VENUE_SMART_FLAGS.POS);
    answers.set(VsPosShiftDocument, { venueShift: SHIFT });
    answers.set(VsPosCloseShiftDocument, {
      closeVenueShift: { ...SHIFT, status: VenueShiftStatus.Closed, difference_paise: 0 },
    });
    renderWithProviders(<CloseShiftScreen />);
    fireEvent.changeText(await screen.findByTestId('field-counted'), '1500');
    fireEvent.press(screen.getByTestId('pos-close-submit'));
    await act(async () => fireEvent.press(screen.getByTestId('pos-close-confirm-confirm')));
    expect(screen.getByTestId('pos-close-result')).toBeTruthy();
    expect(screen.queryByTestId('pos-close-unsynced-at-close')).toBeNull();
    expect(mockFiles.size).toBe(0);
  });
});
