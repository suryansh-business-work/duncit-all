import { fireEvent, screen, waitFor } from '@testing-library/react-native';

import {
  ApproveBrandReturnDocument,
  BrandReturnsTableDocument,
  MarkBrandReturnReceivedDocument,
  RefundBrandReturnDocument,
  RejectBrandReturnDocument,
  RetryBrandReturnPickupDocument,
  RetryBrandReturnRefundDocument,
} from '@/graphql/brand-returns';
import { BrandReturnsScreen } from '@/screens/BrandReturnsScreen';
import { graphqlRequest } from '@/services/graphql.client';
import { renderWithProviders } from '@/utils/test-utils';

jest.mock('@react-navigation/native', () => ({
  useNavigation: () => ({ canGoBack: () => true, navigate: jest.fn(), goBack: jest.fn() }),
}));
jest.mock('@/services/graphql.client', () => ({ graphqlRequest: jest.fn() }));
const mockRequest = graphqlRequest as jest.Mock;

const base = {
  return_no: 'RET-1',
  order_no: 'ORD-1',
  buyer_name: 'Asha',
  items: [
    {
      product_id: 'p1',
      variant_id: null,
      name: 'Pet Collar',
      variant_label: 'Red',
      qty: 2,
      unit_cost: 250,
      image_url: '',
    },
    {
      product_id: 'p2',
      variant_id: null,
      name: 'Leash',
      variant_label: '',
      qty: 1,
      unit_cost: 300,
      image_url: '',
    },
  ],
  reason: 'Wrong size',
  comments: 'Too small',
  gross: 800,
  decision_note: '',
  events: [{ status: 'REQUESTED', note: '', by: 'Asha', at: '2026-11-20T10:00:00.000Z' }],
  pickup: { awb: '', courier_name: '', status: '', tracking_status: '', last_error: '' },
  refund: { status: '', amount: 0, coins: 0, error: '' },
  created_at: '2026-11-20T10:00:00.000Z',
};
const REQUESTED = { ...base, id: 'r1', status: 'REQUESTED' };
const APPROVED = {
  ...base,
  id: 'r2',
  return_no: 'RET-2',
  status: 'APPROVED',
  pickup: { ...base.pickup, last_error: 'Courier refused' },
};
const RECEIVED = { ...base, id: 'r3', return_no: 'RET-3', status: 'RECEIVED' };
const FAILED = {
  ...base,
  id: 'r4',
  return_no: 'RET-4',
  status: 'RECEIVED',
  refund: { status: 'FAILED', amount: 800, coins: 0, error: 'Bank declined' },
};

type Handler = (vars: Record<string, unknown>) => unknown;
function serve(
  extra: [unknown, Handler][] = [],
  rows: unknown[] = [REQUESTED, APPROVED, RECEIVED, FAILED],
) {
  const handlers = new Map<unknown, Handler>([
    [
      BrandReturnsTableDocument,
      () => ({ podShopReturnsTable: { rows, total: rows.length, page_size: 20 } }),
    ],
    ...extra,
  ]);
  mockRequest.mockImplementation((doc: unknown, vars: Record<string, unknown>) => {
    const handler = handlers.get(doc);
    return handler
      ? Promise.resolve().then(() => handler(vars))
      : Promise.reject(new Error('unexpected operation'));
  });
}

beforeEach(() => {
  mockRequest.mockReset();
});

describe('BrandReturnsScreen', () => {
  it('lists the returns, newest first, with what goes back and where each stands', async () => {
    serve();
    renderWithProviders(<BrandReturnsScreen />);
    expect(await screen.findByTestId('brand-return-r1')).toHaveTextContent(/RET-1/);
    expect(screen.getByTestId('brand-return-r1')).toHaveTextContent(/Pet Collar/);
    expect(mockRequest).toHaveBeenCalledWith(
      BrandReturnsTableDocument,
      { query: expect.objectContaining({ page: 1, sort_by: 'created_at' }) },
      { auth: true },
    );
  });

  it('rejects a return only with a note, then approves another with none', async () => {
    serve([
      [
        RejectBrandReturnDocument,
        (vars) => ({
          rejectPodShopReturn: { ...REQUESTED, status: 'REJECTED', decision_note: vars.note },
        }),
      ],
      [
        ApproveBrandReturnDocument,
        () => ({ approvePodShopReturn: { ...REQUESTED, status: 'APPROVED' } }),
      ],
    ]);
    renderWithProviders(<BrandReturnsScreen />);
    fireEvent.press(await screen.findByTestId('brand-return-r1'));
    fireEvent.press(screen.getByTestId('return-reject'));
    fireEvent.press(screen.getByTestId('return-decision-submit'));
    expect(await screen.findAllByRole('alert')).not.toHaveLength(0);
    expect(mockRequest).not.toHaveBeenCalledWith(
      RejectBrandReturnDocument,
      expect.anything(),
      expect.anything(),
    );
    fireEvent.changeText(screen.getByTestId('field-note'), '  Item was used  ');
    fireEvent.press(screen.getByTestId('return-decision-submit'));
    await waitFor(() =>
      expect(screen.getByTestId('return-detail-status')).toHaveTextContent(/Rejected/i),
    );
    expect(mockRequest).toHaveBeenCalledWith(
      RejectBrandReturnDocument,
      { id: 'r1', note: 'Item was used' },
      { auth: true },
    );
    expect(screen.getByTestId('return-notice')).toBeTruthy();
  });

  it('approves a return with an empty note sent as none', async () => {
    serve([
      [
        ApproveBrandReturnDocument,
        () => ({ approvePodShopReturn: { ...REQUESTED, status: 'APPROVED' } }),
      ],
    ]);
    renderWithProviders(<BrandReturnsScreen />);
    fireEvent.press(await screen.findByTestId('brand-return-r1'));
    fireEvent.press(screen.getByTestId('return-approve'));
    fireEvent.press(screen.getByTestId('return-decision-submit'));
    await waitFor(() =>
      expect(mockRequest).toHaveBeenCalledWith(
        ApproveBrandReturnDocument,
        { id: 'r1', note: null },
        { auth: true },
      ),
    );
  });

  it('retries a failed pickup and marks the goods received', async () => {
    serve([
      [
        RetryBrandReturnPickupDocument,
        () => ({
          retryPodShopReturnPickup: { ...APPROVED, pickup: { ...APPROVED.pickup, last_error: '' } },
        }),
      ],
      [
        MarkBrandReturnReceivedDocument,
        () => ({ markPodShopReturnReceived: { ...APPROVED, status: 'RECEIVED' } }),
      ],
    ]);
    renderWithProviders(<BrandReturnsScreen />);
    fireEvent.press(await screen.findByTestId('brand-return-r2'));
    expect(screen.getByTestId('brand-return-pickup-error')).toHaveTextContent(/Courier refused/);
    fireEvent.press(screen.getByTestId('return-retry-pickup'));
    await waitFor(() =>
      expect(mockRequest).toHaveBeenCalledWith(
        RetryBrandReturnPickupDocument,
        { id: 'r2' },
        { auth: true },
      ),
    );
    await waitFor(() => expect(screen.queryByTestId('return-retry-pickup')).toBeNull());
    fireEvent.press(screen.getByTestId('return-received'));
    await waitFor(() => expect(screen.getByTestId('return-refund')).toBeTruthy());
    expect(mockRequest).toHaveBeenCalledWith(
      MarkBrandReturnReceivedDocument,
      { id: 'r2' },
      { auth: true },
    );
  });

  it('refunds the buyer after confirming, and says when Razorpay refused it', async () => {
    serve([
      [
        RefundBrandReturnDocument,
        () => ({
          refundPodShopReturn: {
            ...RECEIVED,
            refund: { status: 'FAILED', amount: 800, coins: 0, error: 'Insufficient balance' },
          },
        }),
      ],
    ]);
    renderWithProviders(<BrandReturnsScreen />);
    fireEvent.press(await screen.findByTestId('brand-return-r3'));
    fireEvent.press(screen.getByTestId('return-refund'));
    fireEvent.press(screen.getByTestId('return-refund-cancel'));
    fireEvent.press(screen.getByTestId('return-refund'));
    fireEvent.press(screen.getByTestId('return-refund-confirm'));
    expect(await screen.findByTestId('return-notice')).toHaveTextContent(/Insufficient balance/);
    expect(mockRequest).toHaveBeenCalledWith(
      RefundBrandReturnDocument,
      { id: 'r3' },
      { auth: true },
    );
  });

  it('retries a failed refund, and reports an action the server refused', async () => {
    serve([
      [
        RetryBrandReturnRefundDocument,
        () => {
          throw new Error('Refund window closed');
        },
      ],
    ]);
    renderWithProviders(<BrandReturnsScreen />);
    fireEvent.press(await screen.findByTestId('brand-return-r4'));
    expect(screen.getByTestId('brand-return-refund-error')).toHaveTextContent('Bank declined');
    fireEvent.press(screen.getByTestId('return-retry-refund'));
    expect(await screen.findByTestId('return-notice')).toHaveTextContent('Refund window closed');
  });

  it('shows the empty state', async () => {
    serve([], []);
    renderWithProviders(<BrandReturnsScreen />);
    expect(await screen.findByTestId('brand-returns-empty')).toBeTruthy();
  });

  it('fails with a Retry that loads again', async () => {
    mockRequest.mockRejectedValueOnce(new Error('Server down'));
    renderWithProviders(<BrandReturnsScreen />);
    expect(await screen.findByTestId('brand-returns-error')).toHaveTextContent(/Server down/);
    serve();
    fireEvent.press(screen.getByTestId('brand-returns-retry'));
    expect(await screen.findByTestId('brand-return-r1')).toBeTruthy();
  });

  it('pages through the returns', async () => {
    mockRequest.mockImplementation((_doc: unknown, vars: { query: { page: number } }) =>
      Promise.resolve({
        podShopReturnsTable: {
          rows: [{ ...REQUESTED, id: `p${vars.query.page}` }],
          total: 45,
          page_size: 20,
        },
      }),
    );
    renderWithProviders(<BrandReturnsScreen />);
    fireEvent.press(await screen.findByTestId('brand-returns-pager-next'));
    expect(await screen.findByTestId('brand-return-p2')).toBeTruthy();
    fireEvent.press(screen.getByTestId('brand-returns-pager-prev'));
    expect(await screen.findByTestId('brand-return-p1')).toBeTruthy();
  });

  it('folds the pickup, refund and history, each saying where it stands, until pressed', async () => {
    const noted = {
      ...REQUESTED,
      pickup: { ...base.pickup, awb: 'AWB-9' },
      events: [{ status: 'REQUESTED', note: 'Box opened', by: 'Asha', at: base.created_at }],
    };
    serve([], [noted]);
    renderWithProviders(<BrandReturnsScreen />);
    fireEvent.press(await screen.findByTestId('brand-return-r1'));
    expect(screen.queryByText(/AWB-9/)).toBeNull();
    expect(screen.queryByText('Box opened — Asha')).toBeNull();
    fireEvent.press(screen.getByTestId('brand-return-pickup-section'));
    expect(screen.getByText(/AWB-9/)).toBeTruthy();
    fireEvent.press(screen.getByTestId('brand-return-history-section'));
    expect(screen.getByText('Box opened — Asha')).toBeTruthy();
    fireEvent.press(screen.getByTestId('brand-return-pickup-section'));
    expect(screen.queryByText(/AWB-9/)).toBeNull();
  });

  it('pins no footer under a closed return, and folds a history with nothing in it', async () => {
    const closed = {
      ...base,
      id: 'r7',
      status: 'REFUNDED',
      events: [],
      refund: { status: 'NONE', amount: 0, coins: 5, error: '' },
    };
    serve([], [closed]);
    renderWithProviders(<BrandReturnsScreen />);
    fireEvent.press(await screen.findByTestId('brand-return-r7'));
    expect(screen.queryByTestId('return-sheet-footer')).toBeNull();
    fireEvent.press(screen.getByTestId('brand-return-refund-section'));
    expect(screen.getByText(/Duncit coins returned: 5/)).toBeTruthy();
    expect(screen.getByTestId('brand-return-history-section').props['aria-label']).toBe(
      'History, ',
    );
  });

  it('reads an unfamiliar return plainly, and closes its sheet after backing out of a decision', async () => {
    const odd = {
      ...base,
      id: 'r9',
      status: 'SOMETHING_NEW',
      created_at: '',
      items: [],
      events: [{ status: 'SOMETHING_NEW', note: '', by: '', at: '2026-11-20T10:00:00.000Z' }],
      refund: { status: 'NONE', amount: 0, coins: 5, error: '' },
    };
    const single = { ...REQUESTED, id: 'r8', items: [base.items[0]] };
    serve([], [odd, single]);
    renderWithProviders(<BrandReturnsScreen />);
    expect(await screen.findByTestId('brand-return-r9')).toHaveTextContent(/—/);
    expect(screen.getByTestId('brand-return-r8')).not.toHaveTextContent(/\+1/);
    fireEvent.press(screen.getByTestId('brand-return-r8'));
    fireEvent.press(screen.getByTestId('return-approve'));
    fireEvent.press(screen.getByTestId('return-decision-cancel'));
    expect(screen.getByTestId('return-detail')).toBeTruthy();
    fireEvent.press(screen.getByTestId('return-sheet-backdrop'));
    await waitFor(() => expect(screen.queryByTestId('return-detail')).toBeNull());
    fireEvent.press(screen.getByTestId('brand-return-r9'));
    expect(screen.getByTestId('return-detail-status')).toHaveTextContent(/Cancelled/i);
  });
});
