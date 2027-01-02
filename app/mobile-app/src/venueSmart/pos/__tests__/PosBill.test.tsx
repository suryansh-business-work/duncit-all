import { act, fireEvent, screen, within } from '@testing-library/react-native';
import { logs } from '@duncit/logs';
import { VENUE_SMART_FLAGS } from '@duncit/utils';

import {
  FoodTaxMode,
  VenuePosDiscountKind,
  VenuePosOrderStatus,
} from '@/generated/graphql/graphql';
import { renderWithProviders } from '@/utils/test-utils';

import {
  VsPosDiscountDocument,
  VsPosHoldDocument,
  VsPosMergeDocument,
  VsPosMoveTableDocument,
  VsPosResumeDocument,
  VsPosSendKitchenDocument,
  VsPosUpdateLinesDocument,
  VsPosVoidDocument,
} from '../mutations';
import { PosBillScreen } from '../PosBillScreen';
import {
  VsPosBillDocument,
  VsPosBillsDocument,
  VsPosStaffDocument,
  VsPosTablesDocument,
} from '../queries';
import { BILL, PAID_BILL, refusal, serveFrom, STAFF, TABLE } from '../__fixtures__/pos';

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
  popTo: jest.fn(),
  replace: jest.fn(),
  goBack: jest.fn(),
  canGoBack: () => true,
};
jest.mock('@react-navigation/native', () => ({
  ...jest.requireActual('@react-navigation/native'),
  useNavigation: () => mockNav,
  useRoute: () => ({ params: { orderId: 'o1' } }),
  useIsFocused: () => true,
}));
let mockUuid = 0;
jest.mock('expo-crypto', () => ({ randomUUID: () => `op-${++mockUuid}` }));

const on = (...keys: string[]) => keys.map((key) => ({ key, enabled: true }));
let answers: Map<unknown, unknown>;
let warn: jest.SpyInstance;

beforeEach(() => {
  mockRequest.mockReset();
  answers = new Map<unknown, unknown>([[VsPosBillDocument, { venuePosOrder: BILL }]]);
  mockRequest.mockImplementation(serveFrom(answers));
  warn = jest.spyOn(logs.mobileApp, 'warn').mockImplementation(() => undefined);
  mockFlags = on(VENUE_SMART_FLAGS.POS);
  mockNav.navigate.mockClear();
});

afterEach(() => warn.mockRestore());

const sent = (doc: unknown) =>
  mockRequest.mock.calls.filter(([call]) => call === doc).map(([, vars]) => vars);
const open = async (bill: object = BILL) => {
  answers.set(VsPosBillDocument, { venuePosOrder: bill });
  renderWithProviders(<PosBillScreen />);
  return screen.findByTestId('pos-bill-totals');
};
const more = async () => {
  await open();
  fireEvent.press(screen.getByTestId('pos-bill-more'));
};

describe('The bill', () => {
  it('says when it did not load', async () => {
    answers.set(VsPosBillDocument, new Error('offline'));
    renderWithProviders(<PosBillScreen />);
    expect(await screen.findByTestId('pos-bill-failed')).toBeTruthy();
    expect(warn).toHaveBeenCalledWith('venue-smart-pos', 'bill', { code: null });
  });

  it('shows what was rung up and its money', async () => {
    const totals = await open();
    expect(screen.getByText('#033 · Table 2')).toBeTruthy();
    expect(screen.getByText('Dine in · Open')).toBeTruthy();
    const chai = screen.getByTestId('pos-bill-line-l1');
    expect(within(chai).getByText('2 × Masala chai')).toBeTruthy();
    expect(within(chai).getByText('Sent to kitchen')).toBeTruthy();
    const latte = screen.getByTestId('pos-bill-line-l2');
    expect(within(latte).getByText('Large · Oat · No sugar')).toBeTruthy();
    expect(within(latte).queryByText('Sent to kitchen')).toBeNull();
    expect(within(totals).getByText('₹340')).toBeTruthy();
    expect(within(screen.getByTestId('pos-bill-tax')).getByText('Tax')).toBeTruthy();
    expect(within(screen.getByTestId('pos-bill-total')).getByText('₹357')).toBeTruthy();
    expect(screen.queryByTestId('pos-bill-paid')).toBeNull();
    expect(screen.queryByTestId('pos-bill-due')).toBeNull();
    expect(screen.queryByTestId('pos-bill-discount')).toBeNull();
  });

  it('shows part payments, refunds, a waiting UPI and tax included', async () => {
    await open({
      ...BILL,
      tax_mode: FoodTaxMode.Inclusive,
      paid_paise: 10_000,
      pending_paise: 5_000,
      refunded_paise: 2_000,
      due_paise: 20_700,
      receipt: null,
    });
    expect(within(screen.getByTestId('pos-bill-tax')).getByText('Tax (included)')).toBeTruthy();
    expect(within(screen.getByTestId('pos-bill-paid')).getByText('₹100')).toBeTruthy();
    expect(within(screen.getByTestId('pos-bill-refunded')).getByText('₹20')).toBeTruthy();
    expect(within(screen.getByTestId('pos-bill-due')).getByText('₹207')).toBeTruthy();
    expect(screen.getByTestId('pos-bill-pending')).toHaveTextContent(
      'A UPI payment of ₹50 is waiting.',
    );
  });

  it('keeps Take payment shut while every line is cancelled', async () => {
    await open({
      ...BILL,
      lines: BILL.lines.map((line) => ({ ...line, voided: true })),
      tax_paise: 0,
    });
    expect(screen.getByText('No items yet.')).toBeTruthy();
    expect(screen.queryByTestId('pos-bill-kitchen')).toBeNull();
    expect(screen.getByTestId('pos-bill-pay').props['aria-disabled']).toBe(true);
  });

  it('opens Take payment for the amount still due', async () => {
    await open();
    expect(screen.getByTestId('pos-bill-pay')).toHaveTextContent('Take payment · ₹357');
    fireEvent.press(screen.getByTestId('pos-bill-pay'));
    expect(mockNav.navigate).toHaveBeenCalledWith('VenueSmartPosPay', { orderId: 'o1' });
  });

  it('sends the new lines to the kitchen and says so', async () => {
    const after = {
      ...BILL,
      version: 4,
      lines: BILL.lines.map((line) => ({ ...line, sent: true })),
    };
    answers.set(VsPosSendKitchenDocument, {
      sendVenuePosKot: { order: after, new_kot_ids: ['k1'] },
    });
    await open();
    await act(async () => fireEvent.press(screen.getByTestId('pos-bill-kitchen')));
    expect(sent(VsPosSendKitchenDocument)).toEqual([
      { input: { order_id: 'o1', client_op_id: expect.any(String) } },
    ]);
    expect(screen.getByTestId('pos-bill-sent-note')).toHaveTextContent('Sent to the kitchen.');
    expect(screen.queryByTestId('pos-bill-kitchen')).toBeNull();
  });

  it('shows why the kitchen send was refused', async () => {
    answers.set(
      VsPosSendKitchenDocument,
      refusal('POS_CONFLICT', 'The bill changed. Pull to refresh.'),
    );
    await open();
    await act(async () => fireEvent.press(screen.getByTestId('pos-bill-kitchen')));
    expect(screen.getByTestId('pos-bill-error')).toHaveTextContent(
      'The bill changed. Pull to refresh.',
    );
    expect(warn).toHaveBeenCalledWith('venue-smart-pos', 'bill', {
      code: 'POS_CONFLICT',
      action: 'kitchen',
    });
  });

  it('says a bill was cancelled even when no reason was kept', async () => {
    await open({ ...BILL, status: VenuePosOrderStatus.Void, void_reason: null });
    expect(screen.getByTestId('pos-bill-void')).toHaveTextContent('This bill was cancelled.');
    expect(screen.getByTestId('pos-bill-back')).toBeTruthy();
  });

  it('opens the receipt of a paid bill and shows what came in', async () => {
    await open({ ...PAID_BILL, refunded_paise: 1_000 });
    expect(screen.getByText('Dine in · Paid')).toBeTruthy();
    expect(screen.queryByTestId('pos-bill-due')).toBeNull();
    expect(screen.queryByTestId('pos-bill-pay')).toBeNull();
    fireEvent.press(screen.getByTestId('pos-bill-receipt'));
    expect(mockNav.navigate).toHaveBeenCalledWith('VenueSmartPosReceipt', { orderId: 'o1' });
  });
});

describe("The order's note for the kitchen", () => {
  const save = () => act(async () => fireEvent.press(screen.getByTestId('pos-note-confirm')));

  it('adds a note to the whole order and keeps the items as they are', async () => {
    const noted = { ...BILL, version: 4, note: 'Serve together' };
    answers.set(VsPosUpdateLinesDocument, { updateVenuePosOrderLines: noted });
    await open({ ...BILL, guests: 4 });
    expect(screen.getByText('Dine in · Open · 4 guests')).toBeTruthy();
    expect(screen.queryByTestId('pos-bill-note')).toBeNull();
    fireEvent.press(screen.getByText('Add a note for the kitchen'));
    fireEvent.changeText(screen.getByTestId('field-note'), '  Serve together ');
    await save();
    expect(sent(VsPosUpdateLinesDocument)).toEqual([
      {
        input: {
          order_id: 'o1',
          client_op_id: expect.any(String),
          expected_version: 3,
          lines: [expect.objectContaining({ line_id: 'l2', dish_id: 'd2', qty: 1 })],
          note: 'Serve together',
          approval: null,
        },
      },
    ]);
    expect(screen.queryByTestId('pos-note')).toBeNull();
    expect(screen.getByTestId('pos-bill-note')).toHaveTextContent('Note: Serve together');
    // The button leads with its note icon's glyph.
    expect(screen.getByTestId('pos-bill-note-edit')).toHaveTextContent('Change the note', {
      exact: false,
    });
  });

  it('starts from the saved note, refuses one too long, and clears it when emptied', async () => {
    answers.set(VsPosUpdateLinesDocument, { updateVenuePosOrderLines: { ...BILL, note: null } });
    await open({ ...BILL, status: VenuePosOrderStatus.Held, note: 'No onion' });
    fireEvent.press(screen.getByTestId('pos-bill-note-edit'));
    expect(screen.getByTestId('field-note').props.value).toBe('No onion');
    fireEvent.changeText(screen.getByTestId('field-note'), 'x'.repeat(301));
    await save();
    expect(screen.getByText('Keep it under 300 characters')).toBeTruthy();
    expect(sent(VsPosUpdateLinesDocument)).toHaveLength(0);
    fireEvent.changeText(screen.getByTestId('field-note'), '');
    await save();
    expect(sent(VsPosUpdateLinesDocument)[0]).toMatchObject({ input: { note: '' } });
    expect(screen.queryByTestId('pos-bill-note')).toBeNull();
  });

  it('only shows the note on a closed bill, and closes the sheet without saving', async () => {
    await open();
    fireEvent.press(screen.getByTestId('pos-bill-note-edit'));
    fireEvent.press(screen.getByTestId('pos-note-close'));
    expect(screen.queryByTestId('pos-note')).toBeNull();
    expect(sent(VsPosUpdateLinesDocument)).toHaveLength(0);
    screen.unmount();
    await open({ ...PAID_BILL, note: 'No onion' });
    expect(screen.getByTestId('pos-bill-note')).toHaveTextContent('Note: No onion');
    expect(screen.queryByTestId('pos-bill-note-edit')).toBeNull();
  });
});

describe('More on an open bill', () => {
  it('lists only what is switched on, and no cancel once money came in', async () => {
    await open({ ...BILL, paid_paise: 100 });
    fireEvent.press(screen.getByTestId('pos-bill-more'));
    expect(screen.getByTestId('pos-action-add')).toBeTruthy();
    expect(screen.getByTestId('pos-action-hold')).toBeTruthy();
    expect(screen.getByTestId('pos-action-merge')).toBeTruthy();
    // A hairline between the rows, none above the first.
    expect(screen.getByTestId('pos-action-add')).toHaveStyle({ borderTopWidth: 0 });
    expect(screen.getByTestId('pos-action-hold')).toHaveStyle({ borderTopWidth: 1 });
    expect(screen.queryByTestId('pos-action-discount')).toBeNull();
    expect(screen.queryByTestId('pos-action-move')).toBeNull();
    expect(screen.queryByTestId('pos-action-void')).toBeNull();
    fireEvent.press(screen.getByTestId('pos-bill-actions-close'));
    expect(screen.queryByTestId('pos-action-add')).toBeNull();
  });

  it('adds items to this bill', async () => {
    await more();
    fireEvent.press(screen.getByTestId('pos-action-add'));
    expect(mockNav.navigate).toHaveBeenCalledWith('VenueSmartPosOrder', {
      registerId: 'reg1',
      type: 'DINE_IN',
      orderId: 'o1',
    });
  });

  it('puts the bill on hold and resumes it', async () => {
    answers.set(VsPosHoldDocument, {
      holdVenuePosOrder: { ...BILL, status: VenuePosOrderStatus.Held, version: 4 },
    });
    await more();
    await act(async () => fireEvent.press(screen.getByTestId('pos-action-hold')));
    expect(sent(VsPosHoldDocument)).toEqual([
      { input: { order_id: 'o1', client_op_id: expect.any(String) } },
    ]);
    expect(screen.getByText('Dine in · On hold')).toBeTruthy();

    answers.set(VsPosResumeDocument, refusal('POS_ORDER_CLOSED', 'This bill is closed.'));
    await act(async () => fireEvent.press(screen.getByTestId('pos-bill-resume')));
    expect(screen.getByTestId('pos-bill-error')).toHaveTextContent('This bill is closed.');
    answers.set(VsPosResumeDocument, { resumeVenuePosOrder: { ...BILL, version: 5 } });
    await act(async () => fireEvent.press(screen.getByTestId('pos-bill-resume')));
    expect(sent(VsPosResumeDocument)).toHaveLength(2);
    expect(screen.getByTestId('pos-bill-pay')).toBeTruthy();
  });

  it('takes rupees off with a reason and shows the new total first', async () => {
    mockFlags = on(VENUE_SMART_FLAGS.POS, VENUE_SMART_FLAGS.POS_DISCOUNTS);
    answers.set(VsPosDiscountDocument, {
      applyVenuePosDiscount: {
        ...BILL,
        version: 4,
        discount_paise: 4_000,
        tax_paise: 1_500,
        total_paise: 31_500,
        due_paise: 31_500,
      },
    });
    await more();
    fireEvent.press(screen.getByTestId('pos-action-discount'));
    await act(async () => fireEvent.press(screen.getByTestId('pos-discount-confirm')));
    expect(screen.getByText('Enter an amount')).toBeTruthy();
    expect(screen.getByText('Say why in a few words')).toBeTruthy();
    fireEvent.changeText(screen.getByTestId('field-value'), '40');
    expect(within(screen.getByTestId('pos-discount-preview')).getByText('₹315')).toBeTruthy();
    fireEvent.changeText(screen.getByTestId('field-reason'), 'Regular guest');
    await act(async () => fireEvent.press(screen.getByTestId('pos-discount-confirm')));
    expect(sent(VsPosDiscountDocument)).toEqual([
      {
        input: {
          order_id: 'o1',
          client_op_id: expect.any(String),
          kind: 'AMOUNT',
          value: 4_000,
          coupon_code: null,
          reason: 'Regular guest',
          approval: null,
        },
      },
    ]);
    expect(screen.queryByTestId('pos-discount')).toBeNull();
    expect(within(screen.getByTestId('pos-bill-discount')).getByText('−₹40')).toBeTruthy();
  });

  it('takes a whole percent off, after a manager PIN when the server asks', async () => {
    mockFlags = on(VENUE_SMART_FLAGS.POS, VENUE_SMART_FLAGS.POS_DISCOUNTS);
    answers.set(VsPosDiscountDocument, refusal('POS_APPROVAL_REQUIRED'));
    answers.set(VsPosStaffDocument, STAFF);
    await more();
    fireEvent.press(screen.getByTestId('pos-action-discount'));
    fireEvent.press(screen.getByTestId('pos-discount-kind-PERCENT'));
    expect(screen.getByTestId('field-value').props['aria-label']).toBe('Percent off');
    fireEvent.changeText(screen.getByTestId('field-value'), '150');
    expect(screen.queryByTestId('pos-discount-preview')).toBeNull();
    fireEvent.changeText(screen.getByTestId('field-reason'), 'Staff');
    await act(async () => fireEvent.press(screen.getByTestId('pos-discount-confirm')));
    expect(screen.getByText('Enter a whole percent from 1 to 100')).toBeTruthy();
    fireEvent.changeText(screen.getByTestId('field-value'), '10');
    await act(async () => fireEvent.press(screen.getByTestId('pos-discount-confirm')));
    expect(await screen.findByTestId('pos-approval-person-st1')).toBeTruthy();
    expect(screen.queryByTestId('pos-discount-confirm')).toBeNull();

    answers.set(VsPosDiscountDocument, {
      applyVenuePosDiscount: { ...BILL, version: 4, discount_paise: 3_400 },
    });
    fireEvent.press(screen.getByTestId('pos-approval-person-st1'));
    fireEvent.changeText(screen.getByTestId('field-pin'), '2468');
    await act(async () => fireEvent.press(screen.getByTestId('pos-approval-submit')));
    const calls = sent(VsPosDiscountDocument) as {
      input: { kind: string; value: number; approval: unknown };
    }[];
    expect(calls.map((call) => [call.input.kind, call.input.value, call.input.approval])).toEqual([
      [VenuePosDiscountKind.Percent, 10, null],
      [VenuePosDiscountKind.Percent, 10, { staff_id: 'st1', pin: '2468' }],
    ]);
    expect(screen.queryByTestId('pos-discount')).toBeNull();
    expect(within(screen.getByTestId('pos-bill-discount')).getByText('−₹34')).toBeTruthy();
  });

  it('cancels a bill with nothing paid, with why, and then goes back to the POS', async () => {
    answers.set(VsPosVoidDocument, refusal('POS_CONFLICT', 'The bill changed.'));
    await more();
    fireEvent.press(screen.getByTestId('pos-action-void'));
    await act(async () => fireEvent.press(screen.getByTestId('pos-void-confirm')));
    expect(screen.getByText('Say why in a few words')).toBeTruthy();
    fireEvent.changeText(screen.getByTestId('field-reason'), 'Wrong table');
    await act(async () => fireEvent.press(screen.getByTestId('pos-void-confirm')));
    expect(screen.getByTestId('pos-void-error')).toHaveTextContent('The bill changed.');

    answers.set(VsPosVoidDocument, {
      voidVenuePosOrder: { ...BILL, status: VenuePosOrderStatus.Void, void_reason: 'Wrong table' },
    });
    await act(async () => fireEvent.press(screen.getByTestId('pos-void-confirm')));
    expect(sent(VsPosVoidDocument)[1]).toEqual({
      input: {
        order_id: 'o1',
        client_op_id: expect.any(String),
        reason: 'Wrong table',
        approval: null,
      },
    });
    expect(screen.getByTestId('pos-bill-void')).toHaveTextContent(
      'This bill was cancelled. Wrong table',
    );
    fireEvent.press(screen.getByTestId('pos-bill-back'));
    expect(mockNav.popTo).toHaveBeenCalledWith('VenueSmartPos');
  });

  it('moves the bill off its table', async () => {
    mockFlags = on(VENUE_SMART_FLAGS.POS, VENUE_SMART_FLAGS.TABLES);
    answers.set(VsPosTablesDocument, { venueTables: { tables: [TABLE] } });
    answers.set(VsPosMoveTableDocument, {
      moveVenuePosOrderTable: { ...BILL, table_id: null, table_label: null },
    });
    await more();
    fireEvent.press(screen.getByTestId('pos-action-move'));
    expect((await screen.findByTestId('pos-table-t1')).props['aria-checked']).toBe(true);
    expect(screen.getByTestId('pos-move-confirm').props['aria-disabled']).toBe(true);
    fireEvent.press(screen.getByTestId('pos-table-none'));
    await act(async () => fireEvent.press(screen.getByTestId('pos-move-confirm')));
    expect(sent(VsPosMoveTableDocument)).toEqual([
      { input: { order_id: 'o1', client_op_id: expect.any(String), table_id: null } },
    ]);
    expect(screen.getByText('#033')).toBeTruthy();
  });

  it('moves a bill with no table onto one', async () => {
    mockFlags = on(VENUE_SMART_FLAGS.POS, VENUE_SMART_FLAGS.TABLES);
    answers.set(VsPosTablesDocument, { venueTables: { tables: [TABLE] } });
    answers.set(VsPosMoveTableDocument, { moveVenuePosOrderTable: BILL });
    await open({ ...BILL, table_id: null, table_label: null });
    fireEvent.press(screen.getByTestId('pos-bill-more'));
    fireEvent.press(screen.getByTestId('pos-action-move'));
    fireEvent.press(await screen.findByTestId('pos-table-t1'));
    await act(async () => fireEvent.press(screen.getByTestId('pos-move-confirm')));
    expect(sent(VsPosMoveTableDocument)[0]).toMatchObject({ input: { table_id: 't1' } });
  });

  it('joins another open bill onto this one', async () => {
    const other = {
      id: 'o2',
      order_no: '#034',
      type: BILL.type,
      table_label: null,
      status: BILL.status,
      total_paise: 12_000,
      due_paise: 12_000,
    };
    const self = { ...other, id: 'o1' };
    answers.set(VsPosBillsDocument, {
      venuePosOrders: { items: [self, other], counts: { open: 2, held: 0 } },
    });
    answers.set(VsPosMergeDocument, { mergeVenuePosOrders: { ...BILL, version: 4 } });
    await more();
    fireEvent.press(screen.getByTestId('pos-action-merge'));
    expect(
      screen.getByText('Its items move onto #033 · Table 2, and the other bill closes.'),
    ).toBeTruthy();
    expect(await screen.findByText('#034 · ₹120')).toBeTruthy();
    expect(screen.queryByTestId('pos-merge-pick-o1')).toBeNull();
    expect(screen.getByTestId('pos-merge-confirm').props['aria-disabled']).toBe(true);
    fireEvent.press(screen.getByTestId('pos-merge-pick-o2'));
    await act(async () => fireEvent.press(screen.getByTestId('pos-merge-confirm')));
    expect(sent(VsPosMergeDocument)).toEqual([
      { input: { target_order_id: 'o1', source_order_id: 'o2', client_op_id: expect.any(String) } },
    ]);
    expect(screen.queryByTestId('pos-merge')).toBeNull();
  });

  it('says when there is no other bill to join', async () => {
    answers.set(VsPosBillsDocument, {
      venuePosOrders: { items: [], counts: { open: 1, held: 0 } },
    });
    await more();
    fireEvent.press(screen.getByTestId('pos-action-merge'));
    expect(await screen.findByTestId('pos-merge-none')).toBeTruthy();
    fireEvent.press(screen.getByTestId('pos-merge-close'));
    expect(screen.queryByTestId('pos-merge-none')).toBeNull();
  });
});
