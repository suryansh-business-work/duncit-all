import { act, fireEvent, screen, within } from '@testing-library/react-native';
import { Share } from 'react-native';
import { logs } from '@duncit/logs';

import { VenueShiftStatus } from '@/generated/graphql/graphql';
import { renderWithProviders } from '@/utils/test-utils';

import { CloseShiftScreen } from '../CloseShiftScreen';
import { VsPosCloseShiftDocument } from '../mutations';
import { VsPosShiftDocument } from '../queries';
import { refusal, serveFrom, SHIFT } from '../__fixtures__/pos';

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
  useRoute: () => ({ params: { shiftId: 'sh1' } }),
  useIsFocused: () => true,
}));
let mockUuid = 0;
jest.mock('expo-crypto', () => ({ randomUUID: () => `op-${++mockUuid}` }));

let answers: Map<unknown, unknown>;
let warn: jest.SpyInstance;

beforeEach(() => {
  mockRequest.mockReset();
  answers = new Map<unknown, unknown>([[VsPosShiftDocument, { venueShift: SHIFT }]]);
  mockRequest.mockImplementation(serveFrom(answers));
  warn = jest.spyOn(logs.mobileApp, 'warn').mockImplementation(() => undefined);
  mockNav.navigate.mockClear();
});

afterEach(() => warn.mockRestore());

const sent = () =>
  mockRequest.mock.calls
    .filter(([call]) => call === VsPosCloseShiftDocument)
    .map(([, vars]) => vars);
const open = async (shift: object = SHIFT) => {
  answers.set(VsPosShiftDocument, { venueShift: shift });
  renderWithProviders(<CloseShiftScreen />);
  return screen.findByTestId('pos-close-takings');
};

describe('Close shift', () => {
  it('says when the shift did not load', async () => {
    answers.set(VsPosShiftDocument, new Error('offline'));
    renderWithProviders(<CloseShiftScreen />);
    expect(await screen.findByTestId('pos-close-failed')).toBeTruthy();
  });

  it('shows the takings by method and what the drawer should hold', async () => {
    const takings = await open();
    expect(within(takings).getByText('Shift summary')).toBeTruthy();
    expect(within(takings).getByText('4 paid bills')).toBeTruthy();
    expect(within(takings).getByText('₹1,500')).toBeTruthy();
    expect(within(takings).getByText('₹800')).toBeTruthy();
    expect(within(takings).getByText('₹200')).toBeTruthy();
    const drawer = screen.getByTestId('pos-close-drawer');
    expect(within(drawer).getByText('₹1,000')).toBeTruthy();
    expect(within(screen.getByTestId('pos-close-expected')).getByText('₹1,500')).toBeTruthy();
    expect(screen.queryByTestId('pos-close-cash-refunds')).toBeNull();
    expect(screen.queryByTestId('pos-close-pending')).toBeNull();
  });

  it('notes UPI still waiting and cash refunds paid out', async () => {
    const totals = { ...SHIFT.totals, cash_refunds_paise: 10_000 };
    await open({ ...SHIFT, pending_upi: 2, totals, expected_cash_paise: null });
    expect(screen.getByTestId('pos-close-pending')).toHaveTextContent(
      '2 UPI payments are still waiting and are not counted yet.',
    );
    expect(within(screen.getByTestId('pos-close-cash-refunds')).getByText('−₹100')).toBeTruthy();
    expect(within(screen.getByTestId('pos-close-expected')).getByText('₹1,400')).toBeTruthy();
  });

  it('says as the cash is counted whether it matches, is short or has extra', async () => {
    await open();
    expect(screen.queryByTestId('pos-close-difference')).toBeNull();
    fireEvent.changeText(screen.getByTestId('field-counted'), '1450');
    expect(screen.getByTestId('pos-close-difference')).toHaveTextContent('Short by ₹50');
    fireEvent.changeText(screen.getByTestId('field-counted'), '1500');
    expect(screen.getByTestId('pos-close-difference')).toHaveTextContent('Cash matches');
    fireEvent.changeText(screen.getByTestId('field-counted'), '1600');
    expect(screen.getByTestId('pos-close-difference')).toHaveTextContent('₹100 extra');
  });

  it('closes only after a confirm and the count, then shows how the drawer came out', async () => {
    answers.set(VsPosCloseShiftDocument, refusal('POS_CONFLICT', 'A bill is still open.'));
    await open();
    fireEvent.press(screen.getByTestId('pos-close-submit'));
    fireEvent.press(screen.getByTestId('pos-close-confirm-cancel'));
    expect(sent()).toHaveLength(0);

    fireEvent.press(screen.getByTestId('pos-close-submit'));
    await act(async () => fireEvent.press(screen.getByTestId('pos-close-confirm-confirm')));
    expect(screen.getByText('Enter an amount')).toBeTruthy();
    expect(sent()).toHaveLength(0);

    fireEvent.changeText(screen.getByTestId('field-counted'), '1450');
    fireEvent.changeText(screen.getByTestId('field-note'), 'Gave change from tips');
    fireEvent.press(screen.getByTestId('pos-close-submit'));
    await act(async () => fireEvent.press(screen.getByTestId('pos-close-confirm-confirm')));
    expect(screen.getByTestId('pos-close-error')).toHaveTextContent('A bill is still open.');
    expect(warn).toHaveBeenCalledWith('venue-smart-pos', 'closeShift', {
      code: 'POS_CONFLICT',
      action: 'close',
    });

    const closed = {
      ...SHIFT,
      status: VenueShiftStatus.Closed,
      counted_cash_paise: 145_000,
      difference_paise: -5_000,
    };
    answers.set(VsPosCloseShiftDocument, { closeVenueShift: closed });
    fireEvent.press(screen.getByTestId('pos-close-submit'));
    await act(async () => fireEvent.press(screen.getByTestId('pos-close-confirm-confirm')));
    expect(sent()[1]).toEqual({
      input: {
        shift_id: 'sh1',
        counted_cash_paise: 145_000,
        unsynced_offline_count: 0,
        note: 'Gave change from tips',
      },
    });
    expect(screen.getByTestId('pos-close-result')).toHaveTextContent('Short by ₹50');
    expect(screen.queryByTestId('field-counted')).toBeNull();
    fireEvent.press(screen.getByTestId('pos-close-done'));
    expect(mockNav.popTo).toHaveBeenCalledWith('VenueSmartPos');
  });

  it('shares the summary before closing, and with the drawer result after', async () => {
    const share = jest.spyOn(Share, 'share').mockResolvedValue({ action: Share.sharedAction });
    await open();
    fireEvent.press(screen.getByTestId('pos-close-share'));
    const early = share.mock.calls[0]?.[0] as { message: string };
    expect(early.message).toContain('Shift summary\n\nTill: Front counter');
    expect(early.message).not.toContain('Cash counted');
    answers.set(VsPosCloseShiftDocument, {
      closeVenueShift: {
        ...SHIFT,
        status: VenueShiftStatus.Closed,
        closed_at: '2026-12-17T18:30:00Z',
        counted_cash_paise: 145_000,
        difference_paise: -5_000,
      },
    });
    fireEvent.changeText(screen.getByTestId('field-counted'), '1450');
    fireEvent.press(screen.getByTestId('pos-close-submit'));
    await act(async () => fireEvent.press(screen.getByTestId('pos-close-confirm-confirm')));
    fireEvent.press(screen.getByTestId('pos-close-share'));
    const { message } = share.mock.calls[1]?.[0] as { message: string };
    expect(message).toContain('Shift summary\n\nTill: Front counter\nCashier: Asha');
    expect(message).toContain('Cash counted: ₹1,450\nCash check: Short by ₹50');
    share.mockRestore();
  });

  it('reads a closed shift with no recorded difference as matching', async () => {
    await open({ ...SHIFT, status: VenueShiftStatus.Closed, difference_paise: null });
    expect(screen.getByTestId('pos-close-result')).toHaveTextContent('Cash matches');
    expect(screen.queryByTestId('pos-close-submit')).toBeNull();
  });
});
