import { act, fireEvent, screen, within } from '@testing-library/react-native';
import { logs } from '@duncit/logs';
import { VENUE_SMART_FLAGS } from '@duncit/utils';

import {
  VenuePosOrderStatus,
  VenuePosPaymentMethod,
  VenuePosPaymentStatus,
} from '@/generated/graphql/graphql';
import { renderWithProviders } from '@/utils/test-utils';

import {
  VsPosCardDocument,
  VsPosCashDocument,
  VsPosCheckUpiDocument,
  VsPosStartUpiDocument,
} from '../mutations';
import { PosPayScreen } from '../PosPayScreen';
import { VsPosBillDocument } from '../queries';
import { UPI_CHECK_MS } from '../useUpiPayment';
import { BILL, opIdsOf, PAID_BILL, refusal, serveFrom } from '../__fixtures__/pos';

const mockRequest = jest.fn();
jest.mock('@/services/graphql.client', () => ({
  graphqlRequest: (...args: unknown[]) => mockRequest(...args),
}));
let mockFlags: { key: string; enabled: boolean }[] | undefined;
jest.mock('@/hooks/useFeatureFlag', () => ({ usePublicFeatureFlags: () => mockFlags }));
jest.mock('@/hooks/useMyVenues', () => ({
  useMyVenues: () => ({ venueId: 'v1', isLoading: false, error: null }),
}));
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
  useRoute: () => ({ params: { orderId: 'o1' } }),
  useIsFocused: () => mockFocused,
}));
let mockUuid = 0;
jest.mock('expo-crypto', () => ({ randomUUID: () => `op-${++mockUuid}` }));

const on = (...keys: string[]) => keys.map((key) => ({ key, enabled: true }));
let answers: Map<unknown, unknown>;
let warn: jest.SpyInstance;

const QR = {
  id: 'p9',
  method: VenuePosPaymentMethod.Upi,
  amount_paise: 35_700,
  status: VenuePosPaymentStatus.Pending,
  tendered_paise: null,
  qr_image_url: 'https://pay.example/qr.png',
  change_paise: null,
  failed_reason: null,
  line_ids: [],
};
const PART_PAID = { ...BILL, paid_paise: 17_850, due_paise: 17_850 };
const result = (key: string, order: object, payment: object | null) => ({
  [key]: { order, payment },
});

beforeEach(() => {
  mockRequest.mockReset();
  answers = new Map<unknown, unknown>([[VsPosBillDocument, { venuePosOrder: BILL }]]);
  mockRequest.mockImplementation(serveFrom(answers));
  warn = jest.spyOn(logs.mobileApp, 'warn').mockImplementation(() => undefined);
  mockFlags = on(VENUE_SMART_FLAGS.POS);
  mockNav.replace.mockClear();
  mockFocused = true;
});

afterEach(() => {
  warn.mockRestore();
  jest.useRealTimers();
});

const sent = (doc: unknown) =>
  mockRequest.mock.calls.filter(([call]) => call === doc).map(([, vars]) => vars);
const open = async (bill: object = BILL) => {
  answers.set(VsPosBillDocument, { venuePosOrder: bill });
  renderWithProviders(<PosPayScreen />);
  return screen.findByTestId('pos-pay-due');
};

describe('Take payment', () => {
  it('says when the bill did not load', async () => {
    answers.set(VsPosBillDocument, new Error('offline'));
    renderWithProviders(<PosPayScreen />);
    expect(await screen.findByTestId('pos-pay-failed')).toBeTruthy();
  });

  it('shows what is due and only cash while UPI and card are off', async () => {
    const due = await open();
    expect(within(due).getByText('₹357')).toBeTruthy();
    expect(screen.getByText('Take ₹357 by')).toBeTruthy();
    expect(screen.getByTestId('pos-pay-CASH')).toBeTruthy();
    expect(screen.queryByTestId('pos-pay-UPI')).toBeNull();
    expect(screen.queryByTestId('pos-pay-CARD')).toBeNull();
  });

  it('splits the bill in equal shares, the first guest paying the smaller one', async () => {
    mockFlags = on(VENUE_SMART_FLAGS.POS, VENUE_SMART_FLAGS.POS_UPI, VENUE_SMART_FLAGS.POS_CARD);
    await open({ ...BILL, due_paise: 35_701 });
    expect(screen.getByTestId('pos-pay-UPI')).toBeTruthy();
    expect(screen.getByTestId('pos-pay-CARD')).toBeTruthy();
    expect(screen.getByText('All at once')).toBeTruthy();
    expect(screen.getByText('1 of 2 · ₹178.50')).toBeTruthy();
    fireEvent.press(screen.getByTestId('pos-pay-share-3'));
    expect(screen.getByText('Take ₹119 by')).toBeTruthy();
  });

  it('asks for all that is left when a bill paid on another phone is too small for the share', async () => {
    await open({ ...BILL, due_paise: 4 });
    fireEvent.press(screen.getByTestId('pos-pay-share-4'));
    expect(screen.getByText('Take ₹0.01 by')).toBeTruthy();
    answers.set(VsPosBillDocument, { venuePosOrder: { ...BILL, due_paise: 3 } });
    mockFocused = false;
    screen.rerender(<PosPayScreen />);
    mockFocused = true;
    await act(async () => screen.rerender(<PosPayScreen />));
    expect(screen.getByText('Take ₹0.03 by')).toBeTruthy();
  });

  it('offers no split on a bill of a paisa or two', async () => {
    await open({ ...BILL, due_paise: 1 });
    expect(screen.queryByTestId('pos-pay-share')).toBeNull();
  });

  it('moves straight to the receipt once the bill is paid', async () => {
    await open(PAID_BILL);
    expect(mockNav.replace).toHaveBeenCalledWith('VenueSmartPosReceipt', { orderId: 'o1' });
  });
});

describe('Splitting by a typed amount', () => {
  const type = (text: string) =>
    act(async () => fireEvent.changeText(screen.getByTestId('field-amount'), text));

  it('takes any whole amount up to what is due, and offers no method until it is one', async () => {
    await open();
    fireEvent.press(screen.getByText('Other amount'));
    expect(screen.queryByTestId('pos-pay-CASH')).toBeNull();
    await type('0');
    expect(screen.getByText('Enter more than ₹0')).toBeTruthy();
    await type('358');
    expect(screen.getByText('At most ₹357 is left to pay')).toBeTruthy();
    expect(screen.queryByTestId('pos-pay-CASH')).toBeNull();
    await type('100');
    expect(screen.getByText('Take ₹100 by')).toBeTruthy();
    await type('357');
    expect(screen.getByText('Take ₹357 by')).toBeTruthy();
  });

  it('takes the typed share and starts the next guest at the whole rest', async () => {
    const rest = { ...BILL, paid_paise: 10_000, due_paise: 25_700 };
    answers.set(VsPosCashDocument, result('recordVenuePosCashPayment', rest, null));
    await open();
    fireEvent.press(screen.getByTestId('pos-pay-share-other'));
    await type('100');
    fireEvent.press(screen.getByTestId('pos-pay-CASH'));
    await act(async () => fireEvent.press(screen.getByTestId('pos-cash-confirm')));
    expect(sent(VsPosCashDocument)).toEqual([
      { input: expect.objectContaining({ amount_paise: 10_000, line_ids: undefined }) },
    ]);
    expect(screen.getByText('Take ₹257 by')).toBeTruthy();
    fireEvent.press(screen.getByTestId('pos-pay-share-other'));
    expect(screen.getByTestId('field-amount').props.value).toBe('');
  });
});

describe('Splitting by item', () => {
  const CHAI_PAID = { ...QR, id: 'p1', amount_paise: 12_600, line_ids: ['l1'] };

  it('asks this guest for their items with their share of the tax, and records which', async () => {
    mockFlags = on(VENUE_SMART_FLAGS.POS, VENUE_SMART_FLAGS.POS_CARD);
    answers.set(
      VsPosCardDocument,
      result(
        'recordVenuePosCardPayment',
        {
          ...BILL,
          paid_paise: 12_600,
          due_paise: 23_100,
          payments: [{ ...CHAI_PAID, status: VenuePosPaymentStatus.Confirmed }],
        },
        null,
      ),
    );
    await open();
    fireEvent.press(screen.getByText('By item'));
    expect(screen.getByTestId('pos-pay-items-none')).toHaveTextContent('Pick at least one item.');
    expect(screen.queryByTestId('pos-pay-CARD')).toBeNull();
    fireEvent(screen.getByLabelText('1 × Latte, ₹220'), 'valueChange', true);
    expect(screen.getByText('Take ₹231 by')).toBeTruthy();
    fireEvent(screen.getByTestId('pos-pay-item-l2-switch'), 'valueChange', false);
    expect(screen.getByTestId('pos-pay-item-l2-switch').props.value).toBe(false);
    fireEvent(screen.getByTestId('pos-pay-item-l1-switch'), 'valueChange', true);
    expect(screen.getByText('Take ₹126 by')).toBeTruthy();
    fireEvent.press(screen.getByTestId('pos-pay-CARD'));
    fireEvent.changeText(screen.getByTestId('field-reference'), 'AUTH42');
    await act(async () => fireEvent.press(screen.getByTestId('pos-card-confirm')));
    expect(sent(VsPosCardDocument)[0]).toMatchObject({
      input: { amount_paise: 12_600, line_ids: ['l1'] },
    });

    fireEvent.press(screen.getByTestId('pos-pay-share-items'));
    const taken = screen.getByLabelText('2 × Masala chai, In another payment');
    expect(taken.props.disabled).toBe(true);
    expect(taken.props.value).toBe(false);
    expect(screen.getByTestId('pos-pay-items-none')).toBeTruthy();
    fireEvent(screen.getByTestId('pos-pay-item-l2-switch'), 'valueChange', true);
    expect(screen.getByText('Take ₹231 by')).toBeTruthy();
  });

  it('reads the bill again when a UPI QR is left waiting, so its items cannot be taken twice', async () => {
    mockFlags = on(VENUE_SMART_FLAGS.POS, VENUE_SMART_FLAGS.POS_UPI);
    answers.set(VsPosStartUpiDocument, result('startVenuePosUpiPayment', BILL, CHAI_PAID));
    await open();
    fireEvent.press(screen.getByTestId('pos-pay-share-items'));
    fireEvent(screen.getByTestId('pos-pay-item-l1-switch'), 'valueChange', true);
    fireEvent.press(screen.getByTestId('pos-pay-UPI'));
    await screen.findByTestId('pos-upi-qr');
    expect(sent(VsPosStartUpiDocument)[0]).toMatchObject({
      input: { amount_paise: 12_600, line_ids: ['l1'] },
    });
    answers.set(VsPosBillDocument, {
      venuePosOrder: {
        ...BILL,
        pending_paise: 12_600,
        due_paise: 23_100,
        payments: [CHAI_PAID],
      },
    });
    await act(async () => fireEvent.press(screen.getByTestId('pos-upi-close')));
    expect(screen.getByTestId('pos-pay-waiting-p1')).toBeTruthy();
    expect(screen.getByText('Take ₹231 by')).toBeTruthy();
    fireEvent.press(screen.getByTestId('pos-pay-share-items'));
    expect(screen.getByTestId('pos-pay-item-l1-switch').props.disabled).toBe(true);
  });

  it('is offered only while there are items to share out', async () => {
    await open({ ...BILL, lines: BILL.lines.slice(0, 1) });
    expect(screen.getByTestId('pos-pay-share-other')).toBeTruthy();
    expect(screen.queryByTestId('pos-pay-share-items')).toBeNull();
    screen.unmount();
    await open({ ...BILL, payments: [{ ...CHAI_PAID, line_ids: ['l1', 'l2'] }] });
    expect(screen.queryByTestId('pos-pay-share-items')).toBeNull();
  });
});

describe('Cash', () => {
  it('works out the change, takes the cash and shows the change to give back', async () => {
    answers.set(
      VsPosCashDocument,
      result('recordVenuePosCashPayment', PAID_BILL, {
        ...QR,
        method: VenuePosPaymentMethod.Cash,
        change_paise: 14_300,
      }),
    );
    await open();
    fireEvent.press(screen.getByTestId('pos-pay-CASH'));
    expect(screen.getByTestId('field-tendered').props.value).toBe('357');
    expect(within(screen.getByTestId('pos-cash-preview')).getByText('₹0')).toBeTruthy();
    expect(screen.getByTestId('pos-cash-quick-2000')).toBeTruthy();
    await act(async () => fireEvent.press(screen.getByTestId('pos-cash-quick-500')));
    expect(within(screen.getByTestId('pos-cash-preview')).getByText('₹143')).toBeTruthy();
    await act(async () => fireEvent.press(screen.getByTestId('pos-cash-confirm')));
    expect(sent(VsPosCashDocument)).toEqual([
      {
        input: {
          order_id: 'o1',
          client_op_id: expect.any(String),
          amount_paise: 35_700,
          tendered_paise: 50_000,
        },
      },
    ]);
    expect(screen.getByTestId('pos-cash-change')).toHaveTextContent('₹143');
    expect(mockNav.replace).not.toHaveBeenCalled();
    fireEvent.press(screen.getByTestId('pos-cash-done-confirm'));
    expect(mockNav.replace).toHaveBeenCalledWith('VenueSmartPosReceipt', { orderId: 'o1' });
  });

  it('refuses cash short of the amount, and retries a refused payment with the same op id', async () => {
    answers.set(VsPosCashDocument, refusal('POS_OVERPAYMENT', 'More than the bill needs.'));
    await open();
    fireEvent.press(screen.getByTestId('pos-pay-CASH'));
    fireEvent.changeText(screen.getByTestId('field-tendered'), '300');
    expect(screen.queryByTestId('pos-cash-preview')).toBeNull();
    await act(async () => fireEvent.press(screen.getByTestId('pos-cash-confirm')));
    expect(screen.getByText('Take at least ₹357')).toBeTruthy();
    expect(sent(VsPosCashDocument)).toHaveLength(0);
    fireEvent.changeText(screen.getByTestId('field-tendered'), '357');
    await act(async () => fireEvent.press(screen.getByTestId('pos-cash-confirm')));
    expect(screen.getByTestId('pos-cash-error')).toHaveTextContent('More than the bill needs.');
    expect(warn).toHaveBeenCalledWith('venue-smart-pos', 'cash', {
      code: 'POS_OVERPAYMENT',
      action: 'cash',
    });
    await act(async () => fireEvent.press(screen.getByTestId('pos-cash-confirm')));
    const ids = opIdsOf(sent(VsPosCashDocument));
    expect(ids).toHaveLength(2);
    expect(new Set(ids).size).toBe(1);
  });

  it('takes one share in exact cash and comes back to the rest of the bill', async () => {
    answers.set(
      VsPosCashDocument,
      result('recordVenuePosCashPayment', PART_PAID, { ...QR, change_paise: null }),
    );
    await open();
    fireEvent.press(screen.getByTestId('pos-pay-share-2'));
    fireEvent.press(screen.getByTestId('pos-pay-CASH'));
    expect(screen.getByTestId('field-tendered').props.value).toBe('179');
    fireEvent.changeText(screen.getByTestId('field-tendered'), '178');
    await act(async () => fireEvent.press(screen.getByTestId('pos-cash-confirm')));
    expect(screen.getByText('Take at least ₹178.50')).toBeTruthy();
    fireEvent.changeText(screen.getByTestId('field-tendered'), '179');
    await act(async () => fireEvent.press(screen.getByTestId('pos-cash-confirm')));
    expect(sent(VsPosCashDocument)[0]).toMatchObject({
      input: { amount_paise: 17_850, tendered_paise: 17_900 },
    });
    expect(screen.queryByTestId('pos-cash')).toBeNull();
    expect(screen.getByText('Take ₹178.50 by')).toBeTruthy();
    expect(screen.getByTestId('pos-pay-share-all').props['aria-checked']).toBe(true);
  });

  it('closes a bill with nothing to pay', async () => {
    answers.set(VsPosCashDocument, result('recordVenuePosCashPayment', PAID_BILL, null));
    await open({ ...BILL, due_paise: 0, total_paise: 0 });
    fireEvent.press(screen.getByTestId('pos-pay-zero'));
    expect(screen.getByText('Nothing to pay on this bill.')).toBeTruthy();
    await act(async () => fireEvent.press(screen.getByTestId('pos-cash-confirm')));
    expect(sent(VsPosCashDocument)[0]).toMatchObject({
      input: { amount_paise: 0, tendered_paise: 0 },
    });
    expect(mockNav.replace).toHaveBeenCalledWith('VenueSmartPosReceipt', { orderId: 'o1' });
  });

  it('closes the cash sheet without taking anything', async () => {
    await open();
    fireEvent.press(screen.getByTestId('pos-pay-CASH'));
    fireEvent.press(screen.getByTestId('pos-cash-close'));
    expect(screen.queryByTestId('pos-cash')).toBeNull();
    fireEvent.press(screen.getByTestId('pos-pay-CASH'));
    fireEvent.press(screen.getByTestId('pos-cash-dismiss'));
    expect(screen.queryByTestId('pos-cash')).toBeNull();
    expect(sent(VsPosCashDocument)).toHaveLength(0);
  });

  it('moves on when the change sheet is closed', async () => {
    answers.set(
      VsPosCashDocument,
      result('recordVenuePosCashPayment', PAID_BILL, { ...QR, change_paise: 100 }),
    );
    await open();
    fireEvent.press(screen.getByTestId('pos-pay-CASH'));
    await act(async () => fireEvent.press(screen.getByTestId('pos-cash-confirm')));
    expect(screen.queryByTestId('pos-cash-done-dismiss')).toBeNull();
    fireEvent.press(screen.getByTestId('pos-cash-done-close'));
    expect(mockNav.replace).toHaveBeenCalledWith('VenueSmartPosReceipt', { orderId: 'o1' });
  });
});

describe('Card', () => {
  it('records a card payment with the slip number', async () => {
    mockFlags = on(VENUE_SMART_FLAGS.POS, VENUE_SMART_FLAGS.POS_CARD);
    answers.set(VsPosCardDocument, result('recordVenuePosCardPayment', PAID_BILL, null));
    await open();
    fireEvent.press(screen.getByTestId('pos-pay-CARD'));
    expect(screen.getByText('Card · ₹357')).toBeTruthy();
    await act(async () => fireEvent.press(screen.getByTestId('pos-card-confirm')));
    expect(screen.getByText('Enter the number on the slip')).toBeTruthy();
    fireEvent.changeText(screen.getByTestId('field-reference'), ' AUTH42 ');
    await act(async () => fireEvent.press(screen.getByTestId('pos-card-confirm')));
    expect(sent(VsPosCardDocument)).toEqual([
      {
        input: {
          order_id: 'o1',
          client_op_id: expect.any(String),
          amount_paise: 35_700,
          card_reference: 'AUTH42',
        },
      },
    ]);
    expect(mockNav.replace).toHaveBeenCalledWith('VenueSmartPosReceipt', { orderId: 'o1' });
  });

  it('closes the card sheet without recording anything', async () => {
    mockFlags = on(VENUE_SMART_FLAGS.POS, VENUE_SMART_FLAGS.POS_CARD);
    await open();
    fireEvent.press(screen.getByTestId('pos-pay-CARD'));
    fireEvent.press(screen.getByTestId('pos-card-close'));
    expect(screen.queryByTestId('pos-card')).toBeNull();
    fireEvent.press(screen.getByTestId('pos-pay-CARD'));
    fireEvent.press(screen.getByTestId('pos-card-dismiss'));
    expect(screen.queryByTestId('pos-card')).toBeNull();
  });
});

describe('UPI', () => {
  beforeEach(() => {
    mockFlags = on(VENUE_SMART_FLAGS.POS, VENUE_SMART_FLAGS.POS_UPI);
  });

  it('shows the QR, checks it, and moves on only when the money is confirmed', async () => {
    answers.set(VsPosStartUpiDocument, result('startVenuePosUpiPayment', BILL, QR));
    answers.set(VsPosCheckUpiDocument, result('checkVenuePosUpiPayment', BILL, QR));
    await open();
    fireEvent.press(screen.getByTestId('pos-pay-UPI'));
    expect(screen.getByTestId('pos-upi-starting')).toBeTruthy();
    expect(await screen.findByTestId('pos-upi-qr')).toBeTruthy();
    expect(screen.getByLabelText('UPI QR code for ₹357')).toBeTruthy();
    expect(screen.getByTestId('pos-upi-waiting')).toHaveTextContent('Waiting for payment…');
    expect(sent(VsPosStartUpiDocument)).toEqual([
      { input: { order_id: 'o1', client_op_id: expect.any(String), amount_paise: 35_700 } },
    ]);

    await act(async () => fireEvent.press(screen.getByTestId('pos-upi-confirm')));
    expect(sent(VsPosCheckUpiDocument)).toEqual([{ input: { order_id: 'o1', payment_id: 'p9' } }]);
    expect(mockNav.replace).not.toHaveBeenCalled();

    answers.set(VsPosCheckUpiDocument, new Error('offline'));
    await act(async () => fireEvent.press(screen.getByTestId('pos-upi-confirm')));
    expect(screen.getByTestId('pos-upi-check-failed')).toBeTruthy();
    expect(warn).toHaveBeenCalledWith('venue-smart-pos', 'upiCheck', { code: null });

    answers.set(
      VsPosCheckUpiDocument,
      result('checkVenuePosUpiPayment', PAID_BILL, {
        ...QR,
        status: VenuePosPaymentStatus.Confirmed,
      }),
    );
    await act(async () => fireEvent.press(screen.getByTestId('pos-upi-confirm')));
    expect(sent(VsPosStartUpiDocument)).toHaveLength(1);
    expect(mockNav.replace).toHaveBeenCalledWith('VenueSmartPosReceipt', { orderId: 'o1' });
  });

  it('asks about a waiting QR every few seconds, and stops once it is answered', async () => {
    jest.useFakeTimers();
    answers.set(VsPosStartUpiDocument, result('startVenuePosUpiPayment', BILL, QR));
    answers.set(VsPosCheckUpiDocument, result('checkVenuePosUpiPayment', BILL, QR));
    await open();
    fireEvent.press(screen.getByTestId('pos-pay-UPI'));
    await screen.findByTestId('pos-upi-qr');
    await act(async () => jest.advanceTimersByTime(UPI_CHECK_MS));
    await act(async () => jest.advanceTimersByTime(UPI_CHECK_MS));
    expect(sent(VsPosCheckUpiDocument)).toHaveLength(2);
    answers.set(
      VsPosCheckUpiDocument,
      result('checkVenuePosUpiPayment', BILL, { ...QR, status: VenuePosPaymentStatus.Failed }),
    );
    await act(async () => jest.advanceTimersByTime(UPI_CHECK_MS));
    expect(screen.getByTestId('pos-upi-failed')).toHaveTextContent(
      'This QR closed without payment.',
    );
    await act(async () => jest.advanceTimersByTime(UPI_CHECK_MS * 3));
    expect(sent(VsPosCheckUpiDocument)).toHaveLength(3);
  });

  it('makes a new QR with a new op id once one closed unpaid', async () => {
    answers.set(
      VsPosStartUpiDocument,
      result('startVenuePosUpiPayment', BILL, {
        ...QR,
        status: VenuePosPaymentStatus.Failed,
        failed_reason: 'The QR expired.',
      }),
    );
    await open();
    fireEvent.press(screen.getByTestId('pos-pay-UPI'));
    expect(await screen.findByTestId('pos-upi-failed')).toHaveTextContent('The QR expired.');
    expect(screen.getByTestId('pos-upi-confirm')).toHaveTextContent('Make a new QR');
    answers.set(VsPosStartUpiDocument, result('startVenuePosUpiPayment', BILL, null));
    await act(async () => fireEvent.press(screen.getByTestId('pos-upi-confirm')));
    expect(screen.getByTestId('pos-upi-failed')).toHaveTextContent(
      'This QR closed without payment.',
    );
    const ids = opIdsOf(sent(VsPosStartUpiDocument));
    expect(ids).toHaveLength(2);
    expect(new Set(ids).size).toBe(2);
  });

  it('asks again with the same op id when the QR could not be made', async () => {
    answers.set(
      VsPosStartUpiDocument,
      refusal('POS_PAYMENT_ACCOUNT_MISSING', 'Add your UPI account first.'),
    );
    await open();
    fireEvent.press(screen.getByTestId('pos-pay-UPI'));
    expect(await screen.findByTestId('pos-upi-error')).toHaveTextContent(
      'Add your UPI account first.',
    );
    expect(screen.queryByTestId('pos-upi-failed')).toBeNull();
    answers.set(
      VsPosStartUpiDocument,
      result('startVenuePosUpiPayment', BILL, { ...QR, qr_image_url: null }),
    );
    await act(async () => fireEvent.press(screen.getByTestId('pos-upi-confirm')));
    expect(screen.getByTestId('pos-upi-waiting')).toBeTruthy();
    expect(screen.queryByTestId('pos-upi-qr')).toBeNull();
    const ids = opIdsOf(sent(VsPosStartUpiDocument));
    expect(ids).toHaveLength(2);
    expect(new Set(ids).size).toBe(1);
  });

  it('reopens a QR already waiting on the bill without making a new one', async () => {
    answers.set(VsPosCheckUpiDocument, result('checkVenuePosUpiPayment', BILL, QR));
    const waiting = { ...QR, id: 'p3', amount_paise: 10_000 };
    await open({ ...BILL, pending_paise: 10_000, due_paise: 25_700, payments: [waiting] });
    fireEvent.press(screen.getByLabelText('UPI ₹100 waiting · tap to check'));
    expect(screen.getByTestId('pos-upi-amount')).toHaveTextContent('₹100');
    expect(screen.getByTestId('pos-upi-qr')).toBeTruthy();
    await act(async () => fireEvent.press(screen.getByTestId('pos-upi-confirm')));
    expect(sent(VsPosCheckUpiDocument)).toEqual([{ input: { order_id: 'o1', payment_id: 'p3' } }]);
    expect(sent(VsPosStartUpiDocument)).toHaveLength(0);
    fireEvent.press(screen.getByTestId('pos-upi-close'));
    expect(screen.queryByTestId('pos-upi')).toBeNull();
  });

  it('makes a new QR when the waiting one turns out closed', async () => {
    answers.set(
      VsPosCheckUpiDocument,
      result('checkVenuePosUpiPayment', BILL, {
        ...QR,
        id: 'p3',
        status: VenuePosPaymentStatus.Failed,
      }),
    );
    answers.set(
      VsPosStartUpiDocument,
      result('startVenuePosUpiPayment', BILL, { ...QR, id: 'p4', amount_paise: 10_000 }),
    );
    const waiting = { ...QR, id: 'p3', amount_paise: 10_000 };
    await open({ ...BILL, pending_paise: 10_000, due_paise: 25_700, payments: [waiting] });
    fireEvent.press(screen.getByTestId('pos-pay-waiting-p3'));
    await act(async () => fireEvent.press(screen.getByTestId('pos-upi-confirm')));
    expect(screen.getByTestId('pos-upi-failed')).toBeTruthy();
    expect(sent(VsPosStartUpiDocument)).toHaveLength(0);
    await act(async () => fireEvent.press(screen.getByTestId('pos-upi-confirm')));
    expect(sent(VsPosStartUpiDocument)).toEqual([
      { input: { order_id: 'o1', client_op_id: expect.any(String), amount_paise: 10_000 } },
    ]);
    expect(screen.getByTestId('pos-upi-waiting')).toBeTruthy();
  });

  it('shows only the waiting QR when it covers the whole bill', async () => {
    const waiting = { ...QR, id: 'p3' };
    await open({ ...BILL, pending_paise: 35_700, due_paise: 0, payments: [waiting] });
    expect(screen.getByTestId('pos-pay-waiting-p3')).toBeTruthy();
    expect(screen.queryByTestId('pos-pay-zero')).toBeNull();
    expect(screen.queryByTestId('pos-pay-UPI')).toBeNull();
    expect(BILL.status).toBe(VenuePosOrderStatus.Open);
  });
});
