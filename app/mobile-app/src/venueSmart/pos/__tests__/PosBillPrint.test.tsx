import { act, fireEvent, screen, within } from '@testing-library/react-native';
import { Share } from 'react-native';
import { logs } from '@duncit/logs';
import { VENUE_SMART_FLAGS } from '@duncit/utils';

import {
  VenueFoodStation,
  VenuePosDiscountKind,
  VenuePosOrderType,
} from '@/generated/graphql/graphql';
import { renderWithProviders } from '@/utils/test-utils';

import { VsPosDiscountDocument } from '../mutations';
import { PosBillScreen } from '../PosBillScreen';
import { VsPosReprintKotDocument } from '../posOps';
import { VsPosBillDocument } from '../queries';
import { BILL, CHAI_LINE, LATTE_LINE, refusal, serveFrom } from '../__fixtures__/pos';

const mockRequest = jest.fn();
jest.mock('@/services/graphql.client', () => ({
  graphqlRequest: (...args: unknown[]) => mockRequest(...args),
}));
let mockFlags: { key: string; enabled: boolean }[] | undefined;
jest.mock('@/hooks/useFeatureFlag', () => ({ usePublicFeatureFlags: () => mockFlags }));
jest.mock('@/hooks/useMyVenues', () => ({
  useMyVenues: () => ({ venueId: 'v1', isLoading: false, error: null }),
}));
jest.mock('@react-navigation/native', () => ({
  ...jest.requireActual('@react-navigation/native'),
  useNavigation: () => ({ navigate: jest.fn(), popTo: jest.fn(), goBack: jest.fn() }),
  useRoute: () => ({ params: { orderId: 'o1' } }),
  useIsFocused: () => true,
}));
let mockUuid = 0;
jest.mock('expo-crypto', () => ({ randomUUID: () => `op-${++mockUuid}` }));

const on = (...keys: string[]) => keys.map((key) => ({ key, enabled: true }));
let answers: Map<unknown, unknown>;
let warn: jest.SpyInstance;
let share: jest.SpyInstance;

beforeEach(() => {
  mockRequest.mockReset();
  answers = new Map<unknown, unknown>();
  mockRequest.mockImplementation(serveFrom(answers));
  warn = jest.spyOn(logs.mobileApp, 'warn').mockImplementation(() => undefined);
  share = jest.spyOn(Share, 'share').mockResolvedValue({ action: Share.sharedAction });
  mockFlags = on(VENUE_SMART_FLAGS.POS, VENUE_SMART_FLAGS.POS_DISCOUNTS);
});

afterEach(() => {
  warn.mockRestore();
  share.mockRestore();
});

const sent = (doc: unknown) =>
  mockRequest.mock.calls.filter(([call]) => call === doc).map(([, vars]) => vars);
const more = async (bill: object = BILL) => {
  answers.set(VsPosBillDocument, { venuePosOrder: bill });
  renderWithProviders(<PosBillScreen />);
  fireEvent.press(await screen.findByTestId('pos-bill-more'));
};

describe('A coupon on the bill', () => {
  it('checks the code by the coupon rule, then sends it in capitals with no rupee value', async () => {
    answers.set(VsPosDiscountDocument, {
      applyVenuePosDiscount: { ...BILL, version: 4, discount_paise: 3_400 },
    });
    await more();
    fireEvent.press(screen.getByTestId('pos-action-discount'));
    fireEvent.press(screen.getByTestId(`pos-discount-kind-${VenuePosDiscountKind.Coupon}`));
    expect(screen.queryByTestId('field-value')).toBeNull();
    expect(screen.queryByTestId('pos-discount-preview')).toBeNull();
    fireEvent.changeText(screen.getByTestId('field-reason'), 'Festival coupon');
    await act(async () => fireEvent.press(screen.getByTestId('pos-discount-confirm')));
    expect(screen.getByText('Enter the coupon code')).toBeTruthy();
    fireEvent.changeText(screen.getByTestId('field-code'), 'x!');
    await act(async () => fireEvent.press(screen.getByTestId('pos-discount-confirm')));
    expect(screen.getByText('Use 3 to 30 letters, numbers, - or _')).toBeTruthy();
    expect(sent(VsPosDiscountDocument)).toHaveLength(0);
    fireEvent.changeText(screen.getByTestId('field-code'), ' diwali-10 ');
    await act(async () => fireEvent.press(screen.getByTestId('pos-discount-confirm')));
    expect(sent(VsPosDiscountDocument)).toEqual([
      {
        input: {
          order_id: 'o1',
          client_op_id: expect.any(String),
          kind: VenuePosDiscountKind.Coupon,
          value: null,
          coupon_code: 'DIWALI-10',
          reason: 'Festival coupon',
          approval: null,
        },
      },
    ]);
    expect(screen.queryByTestId('pos-discount')).toBeNull();
    expect(within(screen.getByTestId('pos-bill-discount')).getByText('−₹34')).toBeTruthy();
  });
});

const KOT = {
  id: 'k1',
  kot_no: 'K-07',
  order_no: '#033',
  order_type: VenuePosOrderType.DineIn,
  table_label: 'Table 2',
  station: VenueFoodStation.Kitchen,
  lines: [{ line_id: 'l1', name: 'Masala chai', size: null, modifiers: [], note: null, qty: 2 }],
};

describe('Printing a kitchen ticket again', () => {
  it('lists each ticket sent, says why a reprint failed, then shares the server copy', async () => {
    answers.set(VsPosReprintKotDocument, refusal('POS_NOT_FOUND', 'That ticket is gone.'));
    await more();
    fireEvent.press(screen.getByTestId('pos-action-kot'));
    const ticket = screen.getByTestId('pos-kot-k1');
    expect(within(ticket).getByText('Ticket 1')).toBeTruthy();
    expect(within(ticket).getByText('2 × Masala chai')).toBeTruthy();
    expect(screen.queryByTestId('pos-kot-l2')).toBeNull();
    await act(async () => fireEvent.press(screen.getByTestId('pos-kot-print-k1')));
    expect(screen.getByTestId('pos-kot-error')).toHaveTextContent('That ticket is gone.');
    expect(share).not.toHaveBeenCalled();

    answers.set(VsPosReprintKotDocument, { reprintVenuePosKot: KOT });
    await act(async () => fireEvent.press(screen.getByTestId('pos-kot-print-k1')));
    expect(sent(VsPosReprintKotDocument)).toEqual([{ kot_id: 'k1' }, { kot_id: 'k1' }]);
    expect(screen.getByTestId('pos-kot-printed')).toHaveTextContent('K-07 is ready to print.');
    expect(share).toHaveBeenCalledWith({
      title: 'K-07',
      message: ['K-07 · Kitchen', '#033 · Table 2 · Dine in', '', '2 × Masala chai'].join('\n'),
    });

    fireEvent.press(screen.getByTestId('pos-kot-reprint-close'));
    expect(screen.queryByTestId('pos-kot-reprint')).toBeNull();
    fireEvent.press(screen.getByTestId('pos-bill-more'));
    fireEvent.press(screen.getByTestId('pos-action-kot'));
    expect(screen.queryByTestId('pos-kot-printed')).toBeNull();
  });

  it('offers no reprint while nothing on the bill has gone to the kitchen', async () => {
    await more({ ...BILL, lines: [LATTE_LINE, { ...CHAI_LINE, voided: true }] });
    expect(screen.getByTestId('pos-action-merge')).toBeTruthy();
    expect(screen.queryByTestId('pos-action-kot')).toBeNull();
  });
});
