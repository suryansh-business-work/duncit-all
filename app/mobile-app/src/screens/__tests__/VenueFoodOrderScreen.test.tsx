import { fireEvent, screen } from '@testing-library/react-native';

import { VenueFoodOrderScreen } from '@/screens/VenueFoodOrderScreen';
import { renderWithProviders } from '@/utils/test-utils';

const mockPopTo = jest.fn();
const mockStart = jest.fn(async () => undefined);
const mockRefetch = jest.fn(async () => undefined);
let mockRead: Record<string, unknown>;
jest.mock('@react-navigation/native', () => ({
  useNavigation: () => ({ popTo: mockPopTo }),
  useRoute: () => ({ params: { venueId: 'v1', orderId: 'o1' } }),
}));
jest.mock('@/hooks/useFoodOrder', () => ({ useFoodOrder: () => mockRead }));
jest.mock('@/hooks/useFoodCheckout', () => ({
  useFoodCheckout: () => ({ start: mockStart, submitting: false, error: null, gateway: {} }),
}));
jest.mock('@/hooks/useTranslation', () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}));
jest.mock('@/components/StackScreen', () => ({
  StackScreen: ({ children }: { children: unknown }) => children,
}));
jest.mock('@/components/checkout/RazorpayWebView', () => ({ RazorpayWebView: () => null }));
jest.mock('@/components/order-detail/OrderDetailTimeline', () => ({
  OrderDetailTimeline: mockStub('timeline'),
}));
jest.mock('@/screens/VenueFoodOrderScreen/FoodOrderPaymentCard', () => ({
  FoodOrderPaymentCard: mockStub('payment-card'),
}));
jest.mock('@/screens/VenueFoodOrderScreen/FoodOrderSummary', () => ({
  FoodOrderSummary: mockStub('summary'),
}));
jest.mock('@/screens/VenueFoodOrderScreen/FoodOrderFollowUp', () => ({
  FoodOrderFollowUp: mockStub('follow-up'),
}));

function mockStub(testID: string) {
  return (props: object) =>
    jest
      .requireActual('react')
      .createElement(jest.requireActual('react-native').View, { ...props, testID });
}

const order = {
  id: 'o1',
  order_no: 'F-1',
  venue_id: 'v1',
  venue_name: 'Cafe',
  status: 'PLACED',
  payment_status: 'PAID',
  created_at: '2027-01-01T10:00:00.000Z',
  cancelled_at: null,
  cancel_reason: '',
  items: [{ item_id: 'i1', quantity: 2 }],
  customer_name: 'Asha',
  customer_phone: '+919876543210',
  table_label: '',
  note: '',
  coupon_code: 'EAT10',
  subscribe_events: true,
};

const mount = (over: Record<string, unknown>) => {
  mockRead = {
    order,
    loading: false,
    error: null,
    errorCode: '',
    clientKey: 'key-1',
    accessKey: 'access-1',
    refetch: mockRefetch,
    ...over,
  };
  renderWithProviders(<VenueFoodOrderScreen />);
};

beforeEach(() => {
  mockPopTo.mockReset();
  mockStart.mockClear();
  mockRefetch.mockClear();
});

describe('VenueFoodOrderScreen', () => {
  it('scrolls back to the rating form when the pinned Send is refused', () => {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { ScrollView } = require('react-native');
    const scrollTo = jest.spyOn(ScrollView.prototype, 'scrollTo');
    scrollTo.mockClear();
    mount({ order: { ...order, status: 'SERVED' } });
    const followUp = screen.getByTestId('follow-up');
    followUp.props.onFeedbackLayout(320);
    followUp.props.onFeedbackInvalid();
    expect(scrollTo).toHaveBeenCalledWith({ y: 320, animated: true });
  });

  it('waits while the order is read', () => {
    mount({ order: null, loading: true });
    expect(screen.getByTestId('food-order-loading')).toBeOnTheScreen();
  });

  it("shows a paid order's progress and goes back to the menu", () => {
    mount({});
    expect(screen.getByTestId('food-order-head')).toBeOnTheScreen();
    expect(screen.getByTestId('timeline')).toBeOnTheScreen();
    fireEvent.press(screen.getByTestId('food-order-back-to-menu'));
    expect(mockPopTo).toHaveBeenCalledWith('VenueDetails', { venueId: 'v1' });
  });

  it('retries an unpaid order with the same key, coupon and opt-in', () => {
    mount({ order: { ...order, payment_status: 'PENDING' } });
    expect(screen.queryByTestId('timeline')).toBeNull();
    fireEvent(screen.getByTestId('payment-card'), 'retry');
    expect(mockStart).toHaveBeenCalledWith({
      venue_id: 'v1',
      items: [{ item_id: 'i1', quantity: 2 }],
      customer_name: 'Asha',
      customer_phone: '+919876543210',
      table_label: null,
      note: null,
      coupon_code: 'EAT10',
      subscribe_events: true,
      client_key: 'key-1',
    });
  });

  it('offers a retry when the read failed', () => {
    mount({ order: null, error: new Error('offline'), errorCode: 'INTERNAL' });
    fireEvent.press(screen.getByText('mweb.ordersHistory.retry'));
    expect(mockRefetch).toHaveBeenCalledTimes(1);
  });

  it('says a link that opens no order was not found', () => {
    mount({ order: null, error: new Error('no'), errorCode: 'NOT_FOUND' });
    expect(screen.getByTestId('food-order-missing')).toBeOnTheScreen();
    expect(screen.queryByTestId('food-order-load-failed')).toBeNull();
  });
});
