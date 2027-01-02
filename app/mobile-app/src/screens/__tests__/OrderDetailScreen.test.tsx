import { fireEvent, screen } from '@testing-library/react-native';

import { OrderDetailScreen } from '@/screens/OrderDetailScreen';
import { renderWithProviders } from '@/utils/test-utils';

const mockPush = jest.fn();
jest.mock('@react-navigation/native', () => ({
  useNavigation: () => ({
    canGoBack: () => true,
    goBack: jest.fn(),
    navigate: jest.fn(),
    push: mockPush,
  }),
  useRoute: () => ({ params: { orderId: 'o1' } }),
}));

const mockReturns = [{ id: 'r1' }];
jest.mock('@/hooks/useOrderDetail', () => ({
  useOrderDetail: () => ({
    order: {
      id: 'o1',
      order_no: 'ord_1',
      payment_id: 'pay-1',
      fulfilment_method: 'PICKUP',
      fulfilment_status: 'PENDING',
      tracking_events: [],
      created_at: '2026-07-20T10:00:00.000Z',
    },
    returns: mockReturns,
    isLoading: false,
    error: '',
    returnsError: '',
    notice: null,
    setNotice: jest.fn(),
    reload: jest.fn(),
  }),
}));
jest.mock('@/hooks/useCancelPodShopReturn', () => ({
  useCancelPodShopReturn: () => ({ error: '', ask: jest.fn() }),
}));

// The screen's own wiring is under test; each card has its own suite.
jest.mock('@/components/order-detail', () => {
  const { Text } = jest.requireActual('react-native');
  const none = () => null;
  return {
    OrderActionsCard: none,
    OrderDetailTimeline: none,
    OrderItemsSection: none,
    OrderShipmentCard: none,
    OrderSummaryCard: none,
    OrderCheckoutSection: (props: {
      order: { id: string };
      returns: { id: string }[];
      onOpen: (orderId: string) => void;
    }) => (
      <Text testID="checkout-stub" onPress={() => props.onOpen('o2')}>
        {`${props.order.id}:${props.returns.map((ret) => ret.id).join(',')}`}
      </Text>
    ),
  };
});
jest.mock('@/components/orders-history', () => ({
  OrderReturnsSection: () => null,
  PodShopReturnSheet: () => null,
  PodShopReturnWithdrawDialog: () => null,
}));

describe('OrderDetailScreen', () => {
  it('hands the checkout section this order and its returns, and stacks a sibling order', () => {
    renderWithProviders(<OrderDetailScreen />);
    expect(screen.getByTestId('checkout-stub')).toHaveTextContent('o1:r1');
    fireEvent.press(screen.getByTestId('checkout-stub'));
    expect(mockPush).toHaveBeenCalledWith('OrderDetail', { orderId: 'o2' });
  });
});
