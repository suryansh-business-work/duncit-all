import { afterEach, describe, expect, it, vi } from 'vitest';
import { light } from '@duncit/auth-tokens';
import { openRazorpayCheckout, type RazorpayOrderData } from '../razorpayCheckout';

const order: RazorpayOrderData = {
  payment_doc_id: 'pd_1',
  key_id: 'rzp_test_key',
  order_id: 'order_1',
  amount: 5000,
  currency: 'INR',
  name: 'Duncit',
  description: 'Pod checkout',
  prefill_email: 'a@b.com',
  prefill_contact: '9999999999',
};

afterEach(() => {
  globalThis.Razorpay = undefined;
});

// The sheet itself is tested where it lives: packages/ui/__tests__/razorpay.test.ts.
describe('openRazorpayCheckout on mWeb', () => {
  it('opens the shared sheet for the order with a pay button in the app green, and passes the result on', async () => {
    const open = vi.fn();
    const sheet = vi.fn().mockImplementation(() => ({ open, on: vi.fn() }));
    globalThis.Razorpay = sheet;
    const onSuccess = vi.fn();
    await openRazorpayCheckout(order, { onSuccess, onFailure: vi.fn() });

    expect(open).toHaveBeenCalledTimes(1);
    const options = sheet.mock.calls[0][0];
    expect(options).toMatchObject({ key: 'rzp_test_key', order_id: 'order_1', amount: 5000, theme: { color: light.primary } });
    const paid = { razorpay_payment_id: 'pay_1', razorpay_order_id: 'order_1', razorpay_signature: 'sig_1' };
    options.handler(paid);
    expect(onSuccess).toHaveBeenCalledWith(paid);
  });
});
