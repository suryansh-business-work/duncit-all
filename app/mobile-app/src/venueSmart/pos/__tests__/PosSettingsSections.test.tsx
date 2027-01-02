import { act, fireEvent, screen, within } from '@testing-library/react-native';
import { Share } from 'react-native';
import { logs } from '@duncit/logs';
import { VENUE_SMART_FLAGS } from '@duncit/utils';

import { FoodTaxMode, VenuePrinterType } from '@/generated/graphql/graphql';
import { renderWithProviders } from '@/utils/test-utils';

import { PosSettingsScreen } from '../PosSettingsScreen';
import { VsPosRegistersDocument, VsPosStaffDocument } from '../queries';
import {
  VsPosEventsDocument,
  VsPosShiftsDocument,
  VsPosTaxDocument,
  VsPosTodayDocument,
} from '../settingsQueries';
import { refusal, REGISTER, serveFrom, SHIFT, STAFF } from '../__fixtures__/pos';
import { CLOSED, EVENT, TODAY } from '../__fixtures__/posSettings';

const mockRequest = jest.fn();
jest.mock('@/services/graphql.client', () => ({
  graphqlRequest: (...args: unknown[]) => mockRequest(...args),
}));
let mockFlags: { key: string; enabled: boolean }[];
jest.mock('@/hooks/useFeatureFlag', () => ({ usePublicFeatureFlags: () => mockFlags }));
jest.mock('@/hooks/useMyVenues', () => ({
  useMyVenues: () => ({ venueId: 'v1', isLoading: false, error: null }),
}));
jest.mock('@/hooks/useDateFormat', () => ({
  useDateFormat: () => ({ formatDateTime: (iso: string) => `at ${iso.slice(11, 16)}` }),
}));
jest.mock('@react-navigation/native', () => ({
  ...jest.requireActual('@react-navigation/native'),
  useNavigation: () => ({ navigate: jest.fn(), goBack: jest.fn(), canGoBack: () => true }),
  useIsFocused: () => true,
}));

let answers: Map<unknown, unknown>;
let warn: jest.SpyInstance;
let share: jest.SpyInstance;

beforeEach(() => {
  mockRequest.mockReset();
  answers = new Map<unknown, unknown>([
    [VsPosRegistersDocument, { venueRegisters: [REGISTER] }],
    [VsPosStaffDocument, STAFF],
    [VsPosTaxDocument, { venuePosMenu: { tax_mode: FoodTaxMode.Inclusive, gst_pct: 5 } }],
    [VsPosShiftsDocument, { venueShifts: [SHIFT, CLOSED] }],
    [VsPosTodayDocument, { venueTodaySummary: TODAY }],
    [VsPosEventsDocument, { venuePosEvents: [EVENT] }],
  ]);
  mockRequest.mockImplementation(serveFrom(answers));
  mockFlags = [
    { key: VENUE_SMART_FLAGS.POS, enabled: true },
    { key: VENUE_SMART_FLAGS.REPORTS, enabled: true },
  ];
  warn = jest.spyOn(logs.mobileApp, 'warn').mockImplementation(() => undefined);
  share = jest.spyOn(Share, 'share').mockResolvedValue({ action: Share.sharedAction });
});

afterEach(() => {
  warn.mockRestore();
  share.mockRestore();
});

const asked = (doc: unknown) =>
  mockRequest.mock.calls.filter(([call]) => call === doc).map(([, vars]) => vars);
const open = async (section?: 'staff' | 'tax' | 'shifts' | 'today' | 'activity') => {
  renderWithProviders(<PosSettingsScreen />);
  await screen.findByTestId('pos-settings-register-reg1');
  if (section) fireEvent.press(screen.getByTestId(`pos-settings-section-${section}`));
};

describe('POS settings sections', () => {
  it('opens on the tills, with each section one tap away', async () => {
    await open();
    for (const name of ['registers', 'staff', 'tax', 'shifts', 'today', 'activity']) {
      expect(screen.getByTestId(`pos-settings-section-${name}`)).toBeTruthy();
    }
    expect(screen.queryByTestId('pos-settings-tax')).toBeNull();
    expect(asked(VsPosStaffDocument)).toEqual([]);
  });

  it('shows the GST its bills are priced with and where to change it', async () => {
    await open('tax');
    const tax = await screen.findByTestId('pos-settings-tax');
    expect(within(tax).getByText('GST 5%, already in your prices.')).toBeTruthy();
    expect(within(tax).getByText('Change it in your food menu settings.')).toBeTruthy();
    expect(asked(VsPosShiftsDocument)).toEqual([]);
  });

  it('leaves the tax line out when it did not load', async () => {
    answers.set(VsPosTaxDocument, new Error('offline'));
    await open('tax');
    await act(async () => undefined);
    expect(screen.queryByTestId('pos-settings-tax')).toBeNull();
    expect(warn).toHaveBeenCalledWith('venue-smart-pos', 'settingsTax', expect.anything());
  });

  it('offers Today only while Reports is on', async () => {
    mockFlags = [{ key: VENUE_SMART_FLAGS.POS, enabled: true }];
    await open();
    expect(screen.queryByTestId('pos-settings-section-today')).toBeNull();
    expect(screen.getByTestId('pos-settings-section-activity')).toBeTruthy();
  });

  it('lists the latest shifts, says which is open, and shares one', async () => {
    await open('shifts');
    const live = await screen.findByTestId('pos-shift-sh1');
    expect(asked(VsPosShiftsDocument)).toEqual([{ venue_id: 'v1', limit: 50 }]);
    expect(within(live).getByText('Open now')).toBeTruthy();
    const closed = screen.getByTestId('pos-shift-sh0');
    expect(within(closed).queryByText('Open now')).toBeNull();
    expect(within(closed).getByText('Cash matches')).toBeTruthy();
    fireEvent.press(screen.getByTestId('pos-shift-sh0-share'));
    const { message, title } = share.mock.calls[0][0] as { message: string; title: string };
    expect(title).toBe('Shift summary');
    expect(message).toContain(
      'Till: Front counter\nCashier: Asha\nOpened: at 09:00\nClosed: at 18:30',
    );
    expect(message).toContain('Total sales: ₹1,500');
  });

  it('says when there is no shift yet', async () => {
    answers.set(VsPosShiftsDocument, { venueShifts: [] });
    await open('shifts');
    expect(await screen.findByTestId('pos-settings-no-shifts')).toHaveTextContent('No shifts yet.');
  });

  it('shows today’s sales, what is waiting and how guests paid', async () => {
    await open('today');
    const sales = await screen.findByTestId('pos-today-sales');
    expect(asked(VsPosTodayDocument)).toEqual([{ venue_id: 'v1' }]);
    expect(screen.getByTestId('pos-today-total')).toHaveTextContent('Sales today₹1,500');
    expect(within(sales).getByText('12% against yesterday')).toBeTruthy();
    expect(screen.getByTestId('pos-today-average')).toHaveTextContent('Average bill₹375');
    const waiting = screen.getByTestId('pos-today-waiting');
    expect(waiting).toHaveTextContent('Open bills2Bills on hold1Refunds waiting3');
    expect(screen.getByTestId('pos-today-method-UPI')).toHaveTextContent('UPI (3)₹1,000');
    expect(screen.getByTestId('pos-today-method-QR')).toHaveTextContent('QR food orders (1)₹500');
  });

  it('reads a day with no sales plainly, with nothing to compare or average', async () => {
    const quiet = {
      ...TODAY,
      total_paise: 0,
      paid_orders: 0,
      average_order_paise: null,
      vs_previous_pct: null,
      by_method: [],
    };
    answers.set(VsPosTodayDocument, { venueTodaySummary: quiet });
    await open('today');
    expect(await screen.findByTestId('pos-today-no-sales')).toHaveTextContent(
      'No sales yet today.',
    );
    expect(screen.getByTestId('pos-today-compare')).toHaveTextContent('Nothing to compare yet');
    expect(screen.queryByTestId('pos-today-average')).toBeNull();
  });

  it('says Today is switched off when the server does', async () => {
    answers.set(VsPosTodayDocument, refusal('FEATURE_DISABLED'));
    await open('today');
    expect(await screen.findByText('This is switched off')).toBeTruthy();
  });

  it('lists who did what at the counter, or that nothing is recorded yet', async () => {
    await open('activity');
    const row = await screen.findByTestId('pos-activity-e1');
    expect(asked(VsPosEventsDocument)).toEqual([{ venue_id: 'v1', limit: 100 }]);
    expect(within(row).getByText('Discount given · #033 · ₹50')).toBeTruthy();
    expect(within(row).getByText('Counter phone, approved by Meera · at 10:15')).toBeTruthy();
    expect(screen.queryByTestId('pos-settings-no-activity')).toBeNull();
  });

  it('says when no activity is recorded yet', async () => {
    answers.set(VsPosEventsDocument, { venuePosEvents: [] });
    await open('activity');
    expect(await screen.findByTestId('pos-settings-no-activity')).toHaveTextContent(
      'Nothing recorded yet.',
    );
  });
});

describe('A till’s test receipt', () => {
  it('shares a test slip with the till and paper width, only once a printer is set up', async () => {
    const printer = { type: VenuePrinterType.Bluetooth, width: 80, name: 'Epson' };
    const withPrinter = {
      ...REGISTER,
      settings: { ...REGISTER.settings, receipt_printer: printer },
    };
    answers.set(VsPosRegistersDocument, { venueRegisters: [withPrinter] });
    await open();
    fireEvent.press(screen.getByLabelText('Change Front counter'));
    fireEvent.press(screen.getByTestId('pos-register-test-receipt'));
    expect(share).toHaveBeenCalledWith({
      title: 'Test receipt',
      message:
        'Test receipt\nFront counter\nPaper width: 80 mm\n\nThis is a test. If you can read it, the printer works.',
    });
    fireEvent(screen.getByTestId('pos-register-printer-switch'), 'valueChange', false);
    expect(screen.queryByTestId('pos-register-test-receipt')).toBeNull();
  });
});
