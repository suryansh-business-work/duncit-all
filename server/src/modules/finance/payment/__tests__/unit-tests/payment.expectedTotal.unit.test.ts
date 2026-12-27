import { assertTotalAsShown, CART_REFRESH } from '../../payment.expectedTotal';

describe('assertTotalAsShown', () => {
  it('passes the same total, and an app that sends none', () => {
    expect(() => assertTotalAsShown(499.5, 499.5)).not.toThrow();
    expect(() => assertTotalAsShown(499.5, 499.5000001)).not.toThrow();
    expect(() => assertTotalAsShown(499.5)).not.toThrow();
    expect(() => assertTotalAsShown(499.5, null)).not.toThrow();
  });

  it('refuses a total that moved either way, naming the new one', () => {
    for (const shown of [450, 550, 0]) {
      expect(() => assertTotalAsShown(500, shown)).toThrow(
        expect.objectContaining({ message: 'The total has changed since you opened this page. Refresh it to see the new total, then pay.', extensions: { code: 'TOTAL_CHANGED', total: 500 } })
      );
    }
  });

  it('tells a cart buyer what to do when the cart holds the old price', () => {
    expect(() => assertTotalAsShown(500, 450, CART_REFRESH)).toThrow('remove the item from your cart and add it again');
  });
});
