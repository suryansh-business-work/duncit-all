import { act, renderHook, waitFor } from '@testing-library/react-native';

import { MobilePublicFinanceDocument } from '@/graphql/checkout';
import {
  MobileCreateRazorpayGiftCardOrderDocument,
  MobileDummyGiftCardCheckoutDocument,
} from '@/graphql/gift-cards';
import type { CheckoutFormValues } from '@/forms/checkout';
import { useGiftCardCheckout } from '@/hooks/useGiftCardCheckout';
import { graphqlRequest } from '@/services/graphql.client';
import { useMeStore } from '@/stores/me.store';
import type { GiftCardSelection } from '@/utils/gift-cards';

jest.mock('@/services/graphql.client', () => ({ graphqlRequest: jest.fn() }));

const request = graphqlRequest as unknown as jest.Mock;
const digital = {
  design_id: 'd1',
  quantity: 2,
  delivery_mode: 'DIGITAL',
  amount: 500,
} as GiftCardSelection;
const values = {
  full_name: ' Riya ',
  email: 'r@d.com',
  phone_extension: '+91',
  phone_number: '98',
  same_as_main: false,
  line1: '12 Main Street',
  gstin: '',
  billing_email: '',
} as CheckoutFormValues;
const shipTo = { line1: '9 Lake Road' } as never;

beforeEach(() => {
  useMeStore.setState({ data: { me: { user_id: 'u1', email: 'r@d.com' } } } as never);
  request.mockReset().mockImplementation((doc: unknown) => {
    if (doc === MobilePublicFinanceDocument)
      return Promise.resolve({ publicFinanceSettings: { currency_symbol: 'Rs' } });
    if (doc === MobileDummyGiftCardCheckoutDocument)
      return Promise.resolve({ dummyGiftCardCheckout: { id: 'pay1', status: 'SUCCESS' } });
    return Promise.resolve({ createRazorpayGiftCardOrder: { order_id: 'order_1' } });
  });
});

const inputOf = (doc: unknown) => request.mock.calls.find((call) => call[0] === doc)?.[1].input;

describe('useGiftCardCheckout', () => {
  it('sends the total on the Pay button beside the card value, on both gateways', async () => {
    const { result } = renderHook(() => useGiftCardCheckout(digital, 1000));
    await waitFor(() => expect(result.current.finance?.currency_symbol).toBe('Rs'));
    await act(async () => {
      expect(await result.current.pay(values)).toMatchObject({ id: 'pay1' });
      expect(await result.current.createRazorpayGiftCardOrder(values)).toMatchObject({
        order_id: 'order_1',
      });
    });
    expect(inputOf(MobileDummyGiftCardCheckoutDocument)).toMatchObject({
      amount: 500,
      quantity: 2,
      expected_total: 1000,
      delivery_mode: 'DIGITAL',
      shipping_address: null,
      contact_name: 'Riya',
    });
    expect(inputOf(MobileCreateRazorpayGiftCardOrderDocument)).toMatchObject({
      expected_total: 1000,
    });
  });

  it('sends the delivery address and the total with the fee for a printed card', async () => {
    const { result } = renderHook(() =>
      useGiftCardCheckout(
        { ...digital, delivery_mode: 'PHYSICAL', recipient_name: 'Asha', message: 'Hi' },
        1060,
      ),
    );
    await act(async () => {
      await result.current.pay(values, shipTo);
    });
    expect(inputOf(MobileDummyGiftCardCheckoutDocument)).toMatchObject({
      expected_total: 1060,
      delivery_mode: 'PHYSICAL',
      shipping_address: { line1: '9 Lake Road' },
      recipient_name: 'Asha',
      message: 'Hi',
    });
  });

  it('stops loading when the finance settings cannot be read', async () => {
    request.mockReset().mockRejectedValue(new Error('offline'));
    const { result } = renderHook(() => useGiftCardCheckout(digital, 1000));
    await waitFor(() => expect(result.current.isLoading).toBe(false));
    expect(result.current.finance).toBeNull();
  });
});
