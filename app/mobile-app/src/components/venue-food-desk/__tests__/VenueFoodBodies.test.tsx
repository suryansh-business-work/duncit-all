import { act, fireEvent, screen, waitFor } from '@testing-library/react-native';
import type { FoodOwnerCoupon, FoodOwnerOrder } from '@duncit/utils';

import { VenueFoodCouponsBody } from '@/components/venue-food-desk/VenueFoodCouponsBody';
import { VenueFoodOrdersBody } from '@/components/venue-food-desk/VenueFoodOrdersBody';
import {
  fetchFoodCouponsPage,
  fetchFoodOrdersPage,
  setFoodCouponActive,
  setFoodOrderStatus,
} from '@/services/venue-food-owner';
import { renderWithProviders } from '@/utils/test-utils';

jest.mock('@/services/venue-food-owner', () => ({
  fetchFoodOrdersPage: jest.fn(),
  setFoodOrderStatus: jest.fn(),
  cancelFoodOrder: jest.fn(),
  fetchFoodCouponsPage: jest.fn(),
  saveFoodCoupon: jest.fn(),
  setFoodCouponActive: jest.fn(),
  deleteFoodCoupon: jest.fn(),
}));
jest.mock('@/hooks/useDateFormat', () => ({
  useDateFormat: () => ({ formatDateTime: (iso: string) => `at ${iso}` }),
}));

const coupon: FoodOwnerCoupon = {
  id: 'c1',
  code: 'TEA10',
  description: '',
  discount_pct: 10,
  min_order_amount: 0,
  valid_from: null,
  valid_until: null,
  max_uses: null,
  per_phone_limit: null,
  used_count: 0,
  is_active: true,
  created_at: '2027-01-01T10:00:00.000Z',
};

const order: FoodOwnerOrder = {
  id: 'o1',
  order_no: 'F-101',
  customer_name: 'Asha',
  customer_phone: '9876543210',
  table_label: 'Table 4',
  note: '',
  items: [],
  subtotal: 200,
  discount_pct: 0,
  discount_amount: 0,
  total: 200,
  currency_symbol: '₹',
  status: 'PLACED',
  payment_status: 'PAID',
  created_at: '2027-01-01T10:00:00.000Z',
};

beforeEach(() => jest.clearAllMocks());

describe('the venue’s food coupon list', () => {
  const draw = async () => {
    jest.mocked(fetchFoodCouponsPage).mockResolvedValue({ rows: [coupon], total: 1 } as never);
    renderWithProviders(<VenueFoodCouponsBody venueId="v1" />);
    await waitFor(() => expect(screen.getByTestId('food-coupon-c1')).toBeOnTheScreen());
    return screen.getByTestId('food-coupon-active-c1-switch');
  };

  it('switches a listed coupon off and says so', async () => {
    jest.mocked(setFoodCouponActive).mockResolvedValue({ ...coupon, is_active: false });
    const toggle = await draw();

    await act(async () => {
      fireEvent(toggle, 'valueChange', false);
    });

    expect(setFoodCouponActive).toHaveBeenCalledWith('c1', false);
    expect(screen.getByTestId('food-coupons-notice')).toHaveTextContent(/TEA10 is off/);
    expect(screen.getByTestId('food-coupon-active-c1-switch').props.value).toBe(false);
  });

  it('puts the switch back when the server refuses', async () => {
    jest.mocked(setFoodCouponActive).mockRejectedValue(new Error('Coupon expired'));
    const toggle = await draw();

    await act(async () => {
      fireEvent(toggle, 'valueChange', false);
    });

    expect(screen.getByTestId('food-coupons-notice')).toHaveTextContent('Coupon expired');
    expect(screen.getByTestId('food-coupon-active-c1-switch').props.value).toBe(true);
  });
});

describe('the venue’s food order board', () => {
  it('lists a paid order and moves it to the next step', async () => {
    jest.mocked(fetchFoodOrdersPage).mockResolvedValue({ rows: [order], total: 1 } as never);
    jest.mocked(setFoodOrderStatus).mockResolvedValue({ ...order, status: 'ACCEPTED' });
    renderWithProviders(<VenueFoodOrdersBody venueId="v1" />);
    await waitFor(() => expect(screen.getByTestId('food-order-o1')).toBeOnTheScreen());

    await act(async () => {
      fireEvent.press(screen.getByTestId('food-order-advance-o1'));
    });

    expect(setFoodOrderStatus).toHaveBeenCalledWith('o1', 'ACCEPTED');
    expect(screen.getByTestId('food-orders-notice')).toHaveTextContent(
      'Order F-101 is now Accepted',
    );
  });
});
