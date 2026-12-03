import { fireEvent, screen, waitFor } from '@testing-library/react-native';

import { BrandDeletionRefundsDocument } from '@/graphql/brand-deletion-refunds';
import { MyBrandOptionsDocument } from '@/graphql/brand-warehouses';
import { BrandDeletionRefundsScreen } from '@/screens/BrandDeletionRefundsScreen';
import { graphqlRequest } from '@/services/graphql.client';
import { renderWithProviders } from '@/utils/test-utils';

const mockNavigate = jest.fn();
jest.mock('@react-navigation/native', () => ({
  useNavigation: () => ({ canGoBack: () => true, navigate: mockNavigate, goBack: jest.fn() }),
}));
jest.mock('@/services/graphql.client', () => ({ graphqlRequest: jest.fn() }));
const mockRequest = graphqlRequest as jest.Mock;

const REFUNDED = {
  id: 'o1',
  order_no: 'ORD-1',
  buyer_name: 'Asha',
  brand_name: 'Paws',
  deletion_request_no: 'DEL-1',
  total: 499,
  currency_symbol: '₹',
  cancelled_at: '2026-11-20T10:00:00.000Z',
  line_items: [
    { name: 'Collar', qty: 2 },
    { name: 'Leash', qty: 1 },
  ],
  refund: {
    status: 'PROCESSED',
    amount: 499,
    coins: 10,
    refunded_at: '2026-11-21T10:00:00.000Z',
    razorpay_refund_id: 'rfnd_1',
    error: '',
  },
};
const FAILED = {
  ...REFUNDED,
  id: 'o2',
  order_no: 'ORD-2',
  brand_name: '',
  deletion_request_no: '',
  currency_symbol: '',
  cancelled_at: null,
  line_items: [{ name: 'Bowl', qty: 1 }],
  refund: {
    status: 'FAILED',
    amount: 0,
    coins: 0,
    refunded_at: null,
    razorpay_refund_id: '',
    error: 'Bank declined',
  },
};
const NONE = {
  ...FAILED,
  id: 'o3',
  order_no: 'ORD-3',
  line_items: [],
  refund: { ...FAILED.refund, status: 'UNKNOWN', error: '' },
};

function serve(rows: unknown[] = [REFUNDED, FAILED, NONE]) {
  mockRequest.mockImplementation((doc: unknown) => {
    if (doc === MyBrandOptionsDocument)
      return Promise.resolve({
        myEcommBrands: [
          { id: 'b1', brand_name: 'Paws' },
          { id: 'b2', brand_name: 'Tails' },
        ],
      });
    if (doc === BrandDeletionRefundsDocument) {
      return Promise.resolve({
        myDeletionRefundsTable: { rows, total: rows.length, page_size: 20 },
      });
    }
    return Promise.reject(new Error('unexpected operation'));
  });
}

beforeEach(() => {
  jest.clearAllMocks();
  mockRequest.mockReset();
});

describe('BrandDeletionRefundsScreen', () => {
  it('lists every refunded order with what goes back and where it stands', async () => {
    serve();
    renderWithProviders(<BrandDeletionRefundsScreen />);
    const refunded = await screen.findByTestId('deletion-refund-o1');
    expect(refunded).toHaveTextContent(/ORD-1/);
    expect(refunded).toHaveTextContent(/Collar/);
    expect(refunded).toHaveTextContent(/DEL-1/);
    expect(refunded).toHaveTextContent(/rfnd_1/);
    expect(screen.getByTestId('deletion-refund-error-o2')).toHaveTextContent(/Bank declined/);
    expect(screen.getByTestId('deletion-refund-o3')).toHaveTextContent(/—/);
    expect(mockRequest).toHaveBeenCalledWith(
      BrandDeletionRefundsDocument,
      { query: expect.objectContaining({ sort_by: 'cancelled_at' }), brandId: null },
      { auth: true },
    );
  });

  it('narrows to one brand and opens an order', async () => {
    serve();
    renderWithProviders(<BrandDeletionRefundsScreen />);
    fireEvent.press(await screen.findByTestId('deletion-refunds-brand-b1'));
    await waitFor(() =>
      expect(mockRequest).toHaveBeenLastCalledWith(
        BrandDeletionRefundsDocument,
        expect.objectContaining({ brandId: 'b1' }),
        { auth: true },
      ),
    );
    fireEvent.press(screen.getByTestId('deletion-refunds-brand-all'));
    await waitFor(() =>
      expect(mockRequest).toHaveBeenLastCalledWith(
        BrandDeletionRefundsDocument,
        expect.objectContaining({ brandId: null }),
        { auth: true },
      ),
    );
    fireEvent.press(await screen.findByTestId('deletion-refund-o1'));
    expect(mockNavigate).toHaveBeenCalledWith('BrandOrderDetail', { id: 'o1' });
  });

  it('still lists every brand when the brand picker fails to load', async () => {
    mockRequest.mockImplementation((doc: unknown) =>
      doc === MyBrandOptionsDocument
        ? Promise.reject(new Error('Brands down'))
        : Promise.resolve({
            myDeletionRefundsTable: { rows: [REFUNDED], total: 1, page_size: 20 },
          }),
    );
    renderWithProviders(<BrandDeletionRefundsScreen />);
    expect(await screen.findByTestId('deletion-refund-o1')).toBeTruthy();
    expect(screen.queryByTestId('deletion-refunds-brand-b1')).toBeNull();
  });

  it('shows the empty state', async () => {
    serve([]);
    renderWithProviders(<BrandDeletionRefundsScreen />);
    expect(await screen.findByTestId('deletion-refunds-empty')).toBeTruthy();
  });

  it('fails with a Retry that loads again', async () => {
    mockRequest.mockRejectedValue(new Error('Server down'));
    renderWithProviders(<BrandDeletionRefundsScreen />);
    expect(await screen.findByTestId('deletion-refunds-error')).toHaveTextContent(/Server down/);
    serve();
    fireEvent.press(screen.getByTestId('deletion-refunds-retry'));
    expect(await screen.findByTestId('deletion-refund-o1')).toBeTruthy();
  });
});
