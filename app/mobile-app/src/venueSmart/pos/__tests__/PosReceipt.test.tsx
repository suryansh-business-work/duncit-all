import { act, fireEvent, screen, within } from '@testing-library/react-native';
import { Share } from 'react-native';
import { logs } from '@duncit/logs';
import { VENUE_SMART_FLAGS } from '@duncit/utils';

import {
  VenuePosOrderStatus,
  VenuePosRefundMethod,
  VenuePosRefundStatus,
} from '@/generated/graphql/graphql';
import { renderWithProviders } from '@/utils/test-utils';

import {
  VsPosApproveRefundDocument,
  VsPosRejectRefundDocument,
  VsPosRequestRefundDocument,
} from '../mutations';
import { PosReceiptScreen } from '../PosReceiptScreen';
import { VsPosBillDocument, VsPosStaffDocument } from '../queries';
import { PAID_BILL, PENDING_REFUND, refusal, serveFrom, STAFF } from '../__fixtures__/pos';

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
  answers = new Map<unknown, unknown>();
  mockRequest.mockImplementation(serveFrom(answers));
  warn = jest.spyOn(logs.mobileApp, 'warn').mockImplementation(() => undefined);
  mockFlags = on(VENUE_SMART_FLAGS.POS, VENUE_SMART_FLAGS.POS_REFUNDS);
  mockNav.navigate.mockClear();
});

afterEach(() => warn.mockRestore());

const sent = (doc: unknown) =>
  mockRequest.mock.calls.filter(([call]) => call === doc).map(([, vars]) => vars);
const open = async (bill: object = PAID_BILL) => {
  answers.set(VsPosBillDocument, { venuePosOrder: bill });
  renderWithProviders(<PosReceiptScreen />);
  return screen.findByTestId('pos-receipt-received');
};
const WITH_REFUND = { ...PAID_BILL, refund_requested_paise: 5_000, refunds: [PENDING_REFUND] };

describe('The receipt', () => {
  it('says when it did not load', async () => {
    answers.set(VsPosBillDocument, new Error('offline'));
    renderWithProviders(<PosReceiptScreen />);
    expect(await screen.findByTestId('pos-receipt-failed')).toBeTruthy();
  });

  it('shows the venue, the bill and what came in by method with the change', async () => {
    mockFlags = on(VENUE_SMART_FLAGS.POS);
    expect(await open()).toHaveTextContent('₹357 received');
    const receipt = screen.getByTestId('pos-receipt');
    expect(within(receipt).getByText('Blue Door Cafe')).toBeTruthy();
    expect(within(receipt).getByText('Hazratganj')).toBeTruthy();
    expect(within(receipt).getByText('Front counter')).toBeTruthy();
    const payments = screen.getByTestId('pos-receipt-payments');
    expect(within(payments).getByText('UPI')).toBeTruthy();
    expect(within(payments).getByText('₹200')).toBeTruthy();
    expect(within(payments).getByText('Change given ₹43')).toBeTruthy();
    expect(screen.queryByTestId('pos-refunds')).toBeNull();
    fireEvent.press(screen.getByTestId('pos-receipt-new'));
    expect(mockNav.popTo).toHaveBeenCalledWith('VenueSmartPos');
  });

  it('shares the receipt as text from the server numbers, under the bill title', async () => {
    const share = jest.spyOn(Share, 'share').mockResolvedValue({ action: Share.sharedAction });
    await open();
    fireEvent.press(screen.getByTestId('pos-receipt-share'));
    expect(share).toHaveBeenCalledWith({
      title: '#033 · Table 2',
      message: [
        'Blue Door Cafe',
        'Hazratganj',
        'Front counter',
        '#033 · Table 2',
        '',
        '2 × Masala chai: ₹120',
        '1 × Latte',
        '   Large · Oat · No sugar: ₹220',
        '',
        'Items: ₹340',
        'Tax: ₹17',
        'Bill total: ₹357',
        'UPI: ₹200',
        'Cash: ₹157',
        'Change given ₹43',
      ].join('\n'),
    });
    share.mockRestore();
  });

  it('prints no venue block when the receipt details are missing, and no area when there is none', async () => {
    await open({ ...PAID_BILL, receipt: { ...PAID_BILL.receipt, venue_area: null } });
    expect(screen.getByText('Blue Door Cafe')).toBeTruthy();
    expect(screen.queryByText('Hazratganj')).toBeNull();
  });

  it('leaves refunds off a bill that is not paid', async () => {
    await open({ ...PAID_BILL, status: VenuePosOrderStatus.Open, receipt: null, payments: [] });
    expect(screen.queryByText('Blue Door Cafe')).toBeNull();
    expect(screen.queryByTestId('pos-refunds')).toBeNull();
  });
});

describe('Refunds', () => {
  it('asks for money back up to what was paid, why and how', async () => {
    const after = {
      ...PAID_BILL,
      refund_requested_paise: 10_000,
      refunds: [
        { ...PENDING_REFUND, amount_paise: 10_000, method: VenuePosRefundMethod.CashDrawer },
      ],
    };
    answers.set(VsPosRequestRefundDocument, { requestVenuePosRefund: after });
    await open();
    fireEvent.press(screen.getByTestId('pos-refund-start'));
    expect(screen.getByText('Up to ₹357 can go back. A manager approves it.')).toBeTruthy();
    expect(screen.getByTestId('field-amount').props.value).toBe('357');
    expect(screen.getByTestId('pos-refund-method-ORIGINAL_UPI').props['aria-checked']).toBe(true);
    fireEvent.changeText(screen.getByTestId('field-amount'), '400');
    await act(async () => fireEvent.press(screen.getByTestId('pos-refund-confirm')));
    expect(screen.getByText('At most ₹357 can go back')).toBeTruthy();
    expect(screen.getByText('Say why in a few words')).toBeTruthy();
    fireEvent.changeText(screen.getByTestId('field-amount'), '100');
    fireEvent.changeText(screen.getByTestId('field-reason'), 'Cold coffee');
    fireEvent.press(screen.getByTestId('pos-refund-method-CASH_DRAWER'));
    await act(async () => fireEvent.press(screen.getByTestId('pos-refund-confirm')));
    expect(sent(VsPosRequestRefundDocument)).toEqual([
      {
        input: {
          order_id: 'o1',
          client_op_id: expect.any(String),
          amount_paise: 10_000,
          reason: 'Cold coffee',
          method: 'CASH_DRAWER',
        },
      },
    ]);
    expect(screen.queryByTestId('pos-refund')).toBeNull();
    expect(
      within(screen.getByTestId('pos-refund-rf1')).getByText('₹100 · Cash from the drawer'),
    ).toBeTruthy();
  });

  it('shows why a refund ask was refused, and closes without asking', async () => {
    answers.set(
      VsPosRequestRefundDocument,
      refusal('POS_REFUND_EXCEEDS', 'That is more than was paid.'),
    );
    await open();
    fireEvent.press(screen.getByTestId('pos-refund-start'));
    fireEvent.changeText(screen.getByTestId('field-reason'), 'Wrong item');
    await act(async () => fireEvent.press(screen.getByTestId('pos-refund-confirm')));
    expect(screen.getByTestId('pos-refund-error')).toHaveTextContent('That is more than was paid.');
    fireEvent.press(screen.getByTestId('pos-refund-close'));
    expect(screen.queryByTestId('pos-refund')).toBeNull();
  });

  it('offers no new refund once everything paid is on its way back', async () => {
    await open({ ...WITH_REFUND, refunded_paise: 30_700 });
    expect(screen.queryByTestId('pos-refund-start')).toBeNull();
    expect(screen.getByText('Waiting for OK')).toBeTruthy();
  });

  it('approves a waiting refund with a manager PIN when the server asks, using the same op id', async () => {
    answers.set(VsPosApproveRefundDocument, refusal('POS_APPROVAL_REQUIRED'));
    answers.set(VsPosStaffDocument, STAFF);
    await open(WITH_REFUND);
    expect(
      within(screen.getByTestId('pos-refund-rf1')).getByText('₹50 · Back to UPI'),
    ).toBeTruthy();
    await act(async () => fireEvent.press(screen.getByTestId('pos-refund-approve-rf1')));
    expect(await screen.findByTestId('pos-approval-person-st1')).toBeTruthy();
    const processed = {
      ...WITH_REFUND,
      refunded_paise: 5_000,
      refunds: [{ ...PENDING_REFUND, status: VenuePosRefundStatus.Processed }],
    };
    answers.set(VsPosApproveRefundDocument, { approveVenuePosRefund: processed });
    fireEvent.press(screen.getByTestId('pos-approval-person-st1'));
    fireEvent.changeText(screen.getByTestId('field-pin'), '1357');
    await act(async () => fireEvent.press(screen.getByTestId('pos-approval-submit')));
    expect(sent(VsPosApproveRefundDocument)).toEqual([
      { input: { order_id: 'o1', refund_id: 'rf1', approval: null } },
      { input: { order_id: 'o1', refund_id: 'rf1', approval: { staff_id: 'st1', pin: '1357' } } },
    ]);
    expect(within(screen.getByTestId('pos-refund-rf1')).getByText('Refunded')).toBeTruthy();
    expect(screen.queryByTestId('pos-refund-approve-rf1')).toBeNull();
    expect(JSON.stringify(warn.mock.calls)).not.toContain('1357');
  });

  it('turns a refund down only after a confirm', async () => {
    const rejected = {
      ...PAID_BILL,
      refunds: [{ ...PENDING_REFUND, status: VenuePosRefundStatus.Rejected }],
    };
    answers.set(VsPosRejectRefundDocument, refusal('POS_CONFLICT', 'Someone else answered it.'));
    await open(WITH_REFUND);
    fireEvent.press(screen.getByTestId('pos-refund-reject-rf1'));
    fireEvent.press(screen.getByTestId('pos-refund-reject-confirm-cancel'));
    expect(sent(VsPosRejectRefundDocument)).toHaveLength(0);

    fireEvent.press(screen.getByTestId('pos-refund-reject-rf1'));
    await act(async () => fireEvent.press(screen.getByTestId('pos-refund-reject-confirm-confirm')));
    expect(screen.getByTestId('pos-refunds-error')).toHaveTextContent('Someone else answered it.');

    answers.set(VsPosRejectRefundDocument, { rejectVenuePosRefund: rejected });
    fireEvent.press(screen.getByTestId('pos-refund-reject-rf1'));
    await act(async () => fireEvent.press(screen.getByTestId('pos-refund-reject-confirm-confirm')));
    expect(sent(VsPosRejectRefundDocument)[1]).toEqual({
      input: { order_id: 'o1', refund_id: 'rf1' },
    });
    expect(within(screen.getByTestId('pos-refund-rf1')).getByText('Turned down')).toBeTruthy();
    expect(screen.queryByTestId('pos-refunds-error')).toBeNull();
  });
});
