// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from 'vitest';
import { screen, waitFor, within } from '@testing-library/react';

import { SETTINGS, card, cartLine, cartOf, order, quoteOf } from '../../../__tests__/support/fixtures';
import { openStore, setUpStoreApp, signInAs, type Answers } from '../../../__tests__/support/store-app';
import type { StoreCart } from '../../../graphql/cart';
import { addressLine, contactLine } from '../stepLines';

setUpStoreApp();
// These shoppers have said where to deliver; the ones who have not are in delivery-location.test.tsx.
beforeEach(() => localStorage.setItem('ecomm_pincode', '201017'));

/** A cart the server keeps: quantities, removals and one good coupon change it. */
function keptCart(start: StoreCart): Answers {
  let cart = start;
  return {
    EcommStoreCart: () => ({ storeCart: cart }),
    EcommStoreSetCartQty: ({ product_id, qty }: { product_id: string; qty: number }) => {
      const lines = cart.lines.map((l) => (l.product_id === product_id ? { ...l, quantity: qty, line_total: l.unit_price * qty } : l)).filter((l) => l.quantity > 0);
      cart = cartOf(lines);
      return { storeSetCartQty: cart };
    },
    EcommStoreApplyCoupon: ({ code }: { code: string }) => {
      if (code && code !== 'PAWS10') throw new Error('No such coupon');
      cart = cartOf(cart.lines, { coupon_code: code, coupon_discount: code ? 50 : 0 });
      return { storeApplyCoupon: cart };
    },
  };
}

const main = () => within(screen.getByRole('main'));

describe('/cart', () => {
  it('says delivery is free once, above the lines, when the basket has earned it', async () => {
    await openStore('/cart', { ...keptCart(cartOf([cartLine('bed', { variant_label: 'Large' })], { savings: 250 })), EcommStoreCartSuggestions: { storeCartSuggestions: [card('mat', { title: 'Soft mat' })] } });
    expect(await main().findByText('You have unlocked free delivery!')).toBeTruthy();
    const summary = main().getByRole('complementary', { name: 'Order summary' });
    expect(within(summary).getByText('Free')).toBeTruthy();
    expect(within(summary).getByText('You save')).toBeTruthy();
    expect(within(summary).queryByText('Delivery charges are worked out at checkout.')).toBeNull();
    expect(main().getByText('Large')).toBeTruthy();
    expect(await main().findByRole('region', { name: 'Goes well with it' })).toBeTruthy();
  });

  it('shows how far free delivery is, and that charges come later, until then', async () => {
    await openStore('/cart', keptCart(cartOf([cartLine('ball', { unit_price: 100, line_total: 100 })])));
    expect(await main().findByText('Add ₹399 more for free delivery')).toBeTruthy();
    expect(main().getByRole('progressbar', { name: 'Progress towards free delivery' }).getAttribute('aria-valuenow')).toBe('20');
    expect(main().getByText('Delivery charges are worked out at checkout.')).toBeTruthy();
  });

  it('says nothing of free delivery in a store that offers none', async () => {
    await openStore('/cart', keptCart(cartOf([cartLine('bed')], { free_shipping_above: 0 })));
    await main().findByRole('complementary', { name: 'Order summary' });
    expect(main().queryByText(/free delivery/)).toBeNull();
    expect(main().queryByRole('progressbar')).toBeNull();
  });

  it('changes how many, removes a line, and ends on a way back to the shop', async () => {
    const { user } = await openStore('/cart', keptCart(cartOf([cartLine('bed')])));
    await user.click(await main().findByTestId('cart-line-inc'));
    expect(await main().findByText('₹499 each')).toBeTruthy();
    await user.click(main().getByRole('button', { name: 'Remove Product bed' }));
    expect((await main().findByRole('link', { name: 'Start shopping' })).getAttribute('href')).toBe('/shop');
    expect(main().queryByRole('complementary')).toBeNull();
  });

  it('takes a coupon, refuses a wrong one, and lets it go', async () => {
    const { user } = await openStore('/cart', keptCart(cartOf([cartLine('bed')])));
    const code = await main().findByRole('textbox', { name: 'Coupon code' });
    await user.type(code, 'nope');
    await user.click(main().getByRole('button', { name: 'Apply' }));
    expect(await main().findByText('No such coupon')).toBeTruthy();
    await user.clear(code);
    await user.type(code, 'paws10');
    await user.click(main().getByRole('button', { name: 'Apply' }));
    expect(await main().findByText('Coupon PAWS10')).toBeTruthy();
    expect(main().getByText('-₹50')).toBeTruthy();
    await user.click(main().getByRole('button', { name: 'Remove coupon' }));
    expect(await main().findByRole('textbox', { name: 'Coupon code' })).toBeTruthy();
  });

  it('holds back checkout while a line or the total needs attention', async () => {
    const lines = [
      cartLine('gone', { name: '', slug: '', issue: 'UNAVAILABLE' }),
      cartLine('few', { issue: 'QTY_REDUCED', requested_qty: 5 }),
      cartLine('none', { max_qty: 0, issue: 'OUT_OF_STOCK' }),
    ];
    await openStore('/cart', keptCart(cartOf(lines, { has_issues: true, min_order_value: 5000, coupon_code: 'OLD', coupon_error: 'This coupon has ended' })));
    expect(await main().findByText('Only 1 available — we lowered it from 5.')).toBeTruthy();
    expect(main().getByText('This product')).toBeTruthy();
    expect(main().getAllByTestId('cart-line-inc')).toHaveLength(1);
    expect(main().getByText('This coupon has ended')).toBeTruthy();
    expect(main().getByText('Add items worth at least ₹5,000 to check out.')).toBeTruthy();
    expect(main().getByRole('link', { name: 'Checkout' }).getAttribute('aria-disabled')).toBe('true');
  });
});

describe('the cart drawer', () => {
  it('opens from the header with the same lines, closer together', async () => {
    const { user, at } = await openStore('/contact', keptCart(cartOf([cartLine('bed')])));
    await user.click(await screen.findByTestId('header-cart'));
    const drawer = await screen.findByRole('dialog', { name: 'Your cart' });
    expect(within(drawer).getByText('You have unlocked free delivery!')).toBeTruthy();
    await user.click(within(drawer).getByRole('link', { name: 'Checkout' }));
    expect(at()).toBe('/checkout');
  });
});

describe('what a finished step says', () => {
  it('is what was given, without the gaps', () => {
    expect(contactLine({ name: 'Asha', email: 'a@b.in', phone: '' })).toBe('Asha, a@b.in');
    expect(contactLine(null)).toBe('');
    expect(addressLine(null)).toBe('');
    expect(addressLine({ name: 'Asha', phone: '9', line1: '12 Park View', line2: '', landmark: 'Gate 2', city: 'Lucknow', state: 'UP', pincode: '226010' })).toBe('Asha, 12 Park View, Gate 2, Lucknow, UP, 226010');
  });
});

describe('/checkout', () => {
  const cart = cartOf([cartLine('bed', { variant_label: 'Large' }), cartLine('gone', { name: '' })]);
  const checkout = (over: Parameters<typeof quoteOf>[1] = {}, answers: Answers = {}) =>
    openStore('/checkout', { ...keptCart(cart), EcommStoreCheckoutQuote: { storeCheckoutQuote: quoteOf(cart, over) }, ...answers });
  type Store = Awaited<ReturnType<typeof checkout>>;

  const giveContact = async ({ user }: Store) => {
    await user.type(await main().findByRole('textbox', { name: /Full name/ }), 'Aarav Sharma');
    await user.type(main().getByRole('textbox', { name: /Email/ }), 'aarav@example.com');
    await user.type(main().getByRole('textbox', { name: /Mobile number/ }), '9000000000');
    await user.click(main().getByRole('button', { name: 'Continue' }));
  };
  const giveAddress = async ({ user }: Store) => {
    await user.type(await main().findByRole('textbox', { name: /House number/ }), '12 Park View');
    // The pincode is the one the store already knows.
    expect(main().getByRole<HTMLInputElement>('textbox', { name: /Pincode/ }).value).toBe('201017');
    await user.type(main().getByRole('textbox', { name: /City/ }), 'Ghaziabad');
    await user.type(main().getByRole('textbox', { name: /State/ }), 'Uttar Pradesh');
    await user.click(main().getByRole('button', { name: 'Deliver here' }));
  };
  const step = (name: string) => main().getByRole('heading', { name }).closest('li') as HTMLElement;

  it('goes step by step to a placed Cash on Delivery order', async () => {
    const store = await checkout({}, {
      EcommStorePlaceOrder: { storePlaceOrder: { status: 'COD_CONFIRMED', payment_doc_id: 'pay-1', order_nos: ['DUN-1'], access_key: 'key-1', razorpay: null, __typename: 'StorePlaceOrderResult' } },
      EcommStoreOrderConfirmation: { storeOrderConfirmation: { status: 'COD_CONFIRMED', payment_doc_id: 'pay-1', payment_id: '', total: 550, currency_symbol: '₹', access_key: 'key-1', orders: [order()], __typename: 'StoreOrderConfirmation' } },
    });
    const { user, at, asked } = store;
    expect((await main().findByRole('link', { name: 'Back to cart' })).getAttribute('href')).toBe('/cart');
    expect(step('Contact').getAttribute('aria-current')).toBe('step');
    await giveContact(store);
    expect(within(step('Contact')).getByText('Aarav Sharma, aarav@example.com, 9000000000')).toBeTruthy();
    await giveAddress(store);
    await user.click(await main().findByRole('radio', { name: /Cash on Delivery/ }));
    await user.click(main().getByRole('button', { name: 'Review order' }));
    const review = step('Review & place order');
    expect(within(review).getAllByRole('definition').map((d) => d.textContent)).toEqual(['Aarav Sharma, aarav@example.com, 9000000000', 'Aarav Sharma, 12 Park View, Ghaziabad, Uttar Pradesh, 201017', 'Cash on Delivery']);
    await user.click(within(review).getByRole('button', { name: /Place order/ }));
    await waitFor(() => expect(at()).toContain('/order/success'));
    expect(asked('EcommStorePlaceOrder')[0]).toMatchObject({ input: { payment_method: 'COD', shipping_address: { pincode: '201017' } } });
  });

  it('goes back to a finished step to change it', async () => {
    const store = await checkout();
    const reached = () => screen.getByTestId('checkout-progress').querySelectorAll('[data-reached="true"]').length;
    expect(reached()).toBe(1);
    await giveContact(store);
    await waitFor(() => expect(reached()).toBe(2));
    await store.user.click(main().getByRole('button', { name: 'Change Contact' }));
    await waitFor(() => expect(reached()).toBe(1));
    expect((await main().findByRole('textbox', { name: /Full name/ }) as HTMLInputElement).value).toBe('Aarav Sharma');
    expect(step('Delivery address').getAttribute('aria-current')).toBeNull();
  });

  it('keeps the goods and the money beside the steps', async () => {
    await checkout({ savings: 100, coupon_discount: 20, shipping_total: 40, cod_fee: 10, round_off: 0.5, gst_amount: 90, etd: '29 Dec', total: 1029 });
    const panel = await main().findByRole('complementary', { name: 'Order summary' });
    expect(await within(panel).findByText('₹1,029')).toBeTruthy();
    expect(within(panel).getAllByRole('listitem').map((li) => li.textContent)).toEqual(['Product bedLarge, Qty 11₹499', 'This productQty 11₹499']);
    expect(within(panel).getByText('₹40')).toBeTruthy();
    expect(within(panel).getByText(/29 Dec/)).toBeTruthy();
    expect(within(panel).getByText('-₹20')).toBeTruthy();
    // The prices already are below MRP: only the coupon comes off the total.
    expect(within(panel).getByText('Savings on MRP').nextSibling?.textContent).toBe('₹100');
    expect(within(panel).getByText('We round the bill up to the next whole rupee.')).toBeTruthy();
  });

  it('lets a quantity change right there, never below one, and prices the order again', async () => {
    const { user, asked } = await checkout();
    const panel = within(await main().findByRole('complementary', { name: 'Order summary' }));
    await waitFor(() => expect(asked('EcommStoreCheckoutQuote')).toHaveLength(1));
    expect(panel.getByRole<HTMLButtonElement>('button', { name: 'One fewer Product bed' }).disabled).toBe(true);
    await user.click(panel.getByRole('button', { name: 'One more Product bed' }));
    await waitFor(() => expect(asked('EcommStoreCheckoutQuote')).toHaveLength(2));
    expect(asked('EcommStoreSetCartQty')).toMatchObject([{ product_id: 'bed', qty: 2 }]);
  });

  it('says why an order cannot be priced or placed as it stands', async () => {
    await checkout({ serviceable: false, below_minimum: true, has_issues: true, coupon_error: 'Coupon ended' });
    const panel = await main().findByRole('complementary', { name: 'Order summary' });
    expect(await within(panel).findByText('We cannot deliver to this pincode yet.')).toBeTruthy();
    expect(within(panel).getByRole('link', { name: 'Review cart' }).getAttribute('href')).toBe('/cart');
    expect(within(panel).getByText('Coupon ended')).toBeTruthy();
  });

  it('shows the cart’s own total and the reason while no price comes back', async () => {
    const store = await checkout({}, { EcommStoreCheckoutQuote: () => { throw new Error('Pricing is down'); } });
    const panel = await main().findByRole('complementary', { name: 'Order summary' });
    expect(await within(panel).findByText('₹998')).toBeTruthy();
    await giveContact(store);
    await giveAddress(store);
    expect(await main().findByText('Pricing is down')).toBeTruthy();
  });

  it('warns that a test store takes no money, and checks a phone before Cash on Delivery', async () => {
    const store = await checkout({}, { EcommStoreSettings: { storeSettings: { ...SETTINGS, dummy_mode: true, cod_requires_otp: true } } });
    await giveContact(store);
    await giveAddress(store);
    expect(await main().findByTestId('checkout-test-mode')).toBeTruthy();
    await store.user.click(main().getByRole('radio', { name: /Cash on Delivery/ }));
    expect(main().queryByTestId('checkout-test-mode')).toBeNull();
    expect((main().getByRole('button', { name: 'Review order' }) as HTMLButtonElement).disabled).toBe(true);
  });

  it('proves the phone for Cash on Delivery with a code, holding the next one back', async () => {
    const challenge = (over: object = {}) => ({ challenge_id: 'cod-1', expires_at: new Date(Date.now() + 300_000).toISOString(), resend_after_seconds: 0, test_code: null, __typename: 'StoreCodOtp', ...over });
    const sends: (object | Error)[] = [new Error('SMS is down'), challenge({ test_code: '111111' }), Object.assign(new Error('Please wait'), { extensions: { retry_after_seconds: 45 } })];
    const verdicts: (boolean | Error)[] = [false, new Error('Too many tries'), true];
    const next = <T,>(queue: (T | Error)[]): T => {
      const value = queue.shift() as T | Error;
      if (value instanceof Error) throw value;
      return value;
    };
    const store = await checkout({}, {
      EcommStoreSettings: { storeSettings: { ...SETTINGS, cod_requires_otp: true } },
      EcommStoreRequestCodOtp: () => ({ storeRequestCodOtp: next(sends) }),
      EcommStoreVerifyCodOtp: () => ({ storeVerifyCodOtp: next(verdicts) }),
    });
    await giveContact(store);
    await giveAddress(store);
    await store.user.click(await main().findByRole('radio', { name: /Cash on Delivery/ }));
    await store.user.click(main().getByRole('button', { name: 'Send code' }));
    expect(await main().findByText('SMS is down')).toBeTruthy();
    await store.user.click(main().getByRole('button', { name: 'Send code' }));
    expect(await main().findByText(/111111/)).toBeTruthy();
    expect(main().getByRole('timer').textContent).toMatch(/^Code expires in (5:00|4:5\d)$/);
    await store.user.click(main().getByRole('button', { name: 'Send again' }));
    expect(await main().findByText('Please wait')).toBeTruthy();
    expect((main().getByRole('button', { name: /^Resend in 0:4\d$/ }) as HTMLButtonElement).disabled).toBe(true);

    await store.user.type(within(main().getByRole('timer').closest('form') as HTMLElement).getByRole('textbox'), '123456');
    const verify = () => store.user.click(main().getByRole('button', { name: 'Verify' }));
    await verify();
    expect(await main().findByText('That code did not match. Please try again.')).toBeTruthy();
    await verify();
    expect(await main().findByText('Too many tries')).toBeTruthy();
    await verify();
    expect(await main().findByText('9000000000 is verified for Cash on Delivery.')).toBeTruthy();
    expect(store.asked('EcommStoreVerifyCodOtp').at(-1)).toEqual({ challenge_id: 'cod-1', code: '123456' });
  });

  it('offers a signed-in shopper an address to keep, and no Duncit Coins', async () => {
    const store = await checkout({}, {
      ...signInAs(),
      EcommStoreMyAddresses: { myAddresses: [] },
      EcommStoreSaveAddress: () => { throw new Error('Address book is full'); },
    });
    await store.user.click(await main().findByRole('button', { name: 'Continue' }));
    expect((await main().findByRole('checkbox', { name: 'Save this address to my account' }) as HTMLInputElement).checked).toBe(true);
    await store.user.click(main().getByRole('checkbox', { name: 'Save this address to my account' }));
    await giveAddress(store);
    const review = await main().findByRole('button', { name: 'Review order' });
    expect(main().queryByText(/Duncit Coins/)).toBeNull();
    expect(store.asked('EcommStoreCheckoutQuote').at(-1)).not.toHaveProperty('input.redeem_coins');
    await waitFor(() => expect((review as HTMLButtonElement).disabled).toBe(false));
    await store.user.click(main().getByRole('button', { name: 'Review order' }));
    expect(within(step('Review & place order')).getByText('Pay online (UPI, cards, net banking)')).toBeTruthy();
  });

  it('has nothing to check out with an empty cart', async () => {
    await openStore('/checkout');
    expect(await main().findByRole('link', { name: 'Start shopping' })).toBeTruthy();
  });

  describe('what placing an order agrees to', () => {
    const policies = [{ slug: 'terms', title: '', __typename: 'StoreCheckoutPolicy' }, { slug: 'privacy-policy', title: 'Privacy policy', __typename: 'StoreCheckoutPolicy' }, { slug: 'cancellation', title: '', __typename: 'StoreCheckoutPolicy' }];
    const refusing = (code: string, answers: Answers = {}) => checkout({ total: 998 }, {
      EcommStorePlaceOrder: () => { throw Object.assign(new Error(`Refused: ${code}`), { extensions: { code } }); },
      ...answers,
    });
    const toReview = async (store: Store) => {
      await giveContact(store);
      await giveAddress(store);
      await store.user.click(await main().findByRole('button', { name: 'Review order' }));
    };
    const place = (store: Store) => store.user.click(main().getByRole('button', { name: /Place order/ }));

    it('is linked, sent with the total on screen, and read again when it changed meanwhile', async () => {
      let hash = 'terms-1';
      const store = await refusing('TERMS_CHANGED', { EcommStoreSettings: () => ({ storeSettings: { ...SETTINGS, checkout_policies: policies, terms_hash: hash } }) });
      await toReview(store);
      const links = within(main().getByTestId('checkout-terms')).getAllByRole('link');
      expect(links.map((a) => [a.textContent, a.getAttribute('href'), a.getAttribute('target')])).toEqual([
        ['Terms of sale(opens in a new tab)', '/pages/terms', '_blank'],
        ['Privacy policy(opens in a new tab)', '/pages/privacy-policy', '_blank'],
        ['cancellation(opens in a new tab)', '/pages/cancellation', '_blank'],
      ]);
      hash = 'terms-2';
      await place(store);
      expect(await main().findByText('Refused: TERMS_CHANGED')).toBeTruthy();
      expect(store.asked('EcommStorePlaceOrder')[0]).toMatchObject({ input: { terms_hash: 'terms-1', expected_total: 998 } });
      await waitFor(() => expect(store.asked('EcommStoreSettings')).toHaveLength(2));
      await place(store);
      await waitFor(() => expect(store.asked('EcommStorePlaceOrder').at(-1)).toMatchObject({ input: { terms_hash: 'terms-2' } }));
    });

    it('is not claimed by a store with no policies, and a changed total is priced again', async () => {
      const store = await refusing('TOTAL_CHANGED', { EcommStoreSettings: { storeSettings: { ...SETTINGS, terms_hash: '' } } });
      await toReview(store);
      expect(main().queryByTestId('checkout-terms')).toBeNull();
      const priced = store.asked('EcommStoreCheckoutQuote').length;
      await place(store);
      await waitFor(() => expect(store.asked('EcommStoreCheckoutQuote').length).toBeGreaterThan(priced));
      expect((store.asked('EcommStorePlaceOrder')[0].input as Record<string, unknown>).terms_hash).toBeUndefined();
    });
  });

  it('says so in place when the order is refused', async () => {
    const store = await checkout({}, { EcommStorePlaceOrder: () => { throw new Error('Stock just ran out'); } });
    await giveContact(store);
    await giveAddress(store);
    await store.user.click(await main().findByRole('button', { name: 'Review order' }));
    await store.user.click(main().getByRole('button', { name: /Place order/ }));
    expect(await main().findByText('Stock just ran out')).toBeTruthy();
  });
});

describe('/order/success', () => {
  const placed = (over: Record<string, unknown> = {}, settings = {}) =>
    openStore('/order/success?payment=pay-1', {
      EcommStoreSettings: { storeSettings: { ...SETTINGS, ...settings } },
      EcommStoreOrderConfirmation: { storeOrderConfirmation: { status: 'PAID', payment_doc_id: 'pay-1', payment_id: 'p', total: 550, currency_symbol: '₹', access_key: '', orders: [order()], __typename: 'StoreOrderConfirmation', ...over } },
    });

  it('thanks the shopper and says what happens next', async () => {
    await placed({ status: 'COD_CONFIRMED', access_key: 'key-1' });
    expect(await screen.findByRole('heading', { level: 1, name: 'Order placed. Tails are wagging.' })).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Track order DUN-1' }).getAttribute('href')).toContain('key-1');
    expect(main().getAllByRole('definition').map((d) => d.textContent)).toEqual(['Aarav Sharma, 12 Park View, Ghaziabad, Uttar Pradesh, 201017', 'Sent to 9000000000', 'You have 7 days to return it after delivery.']);
    const panel = main().getByRole('complementary', { name: 'Order DUN-1' });
    expect(within(panel).getByRole('listitem').textContent).toBe('Puppy food1 kg, Qty 2₹550');
    expect(within(panel).getByText('Free')).toBeTruthy();
    expect(within(panel).getByText('To pay on delivery')).toBeTruthy();
  });

  it('leaves out what the order does not have, and shows what was returned', async () => {
    const paid = order({ payment_method: 'PREPAID', payment_state: 'PAID', shipping_address: null, shipping_charge: 40, discount_total: 25, amount_paid: 565, items: [{ ...order().items[0], returned_qty: 1 }] });
    await placed({ orders: [paid] }, { returns_enabled: false });
    expect((await screen.findByRole('link', { name: 'Track order DUN-1' })).getAttribute('href')).not.toContain('key');
    expect(main().queryByRole('definition')).toBeNull();
    expect(main().getByRole('listitem').textContent).toContain('1 on a return');
    expect(main().getByText('₹40')).toBeTruthy();
    expect(main().getByText('-₹25')).toBeTruthy();
    expect(main().getByText('Amount paid')).toBeTruthy();
  });

  it('is plain about a payment that failed, and an order it cannot find', async () => {
    const { unmount } = await placed({ status: 'FAILED', orders: [] });
    expect(await screen.findByRole('heading', { level: 1, name: 'Your payment did not go through.' })).toBeTruthy();
    unmount();
    await openStore('/order/success');
    expect(await main().findByText('We could not find this order.')).toBeTruthy();
  });
});

describe('an order being followed', () => {
  it('shows its journey, its courier and its address', async () => {
    const shipped = order({ awb: 'AWB9', courier_name: 'Delhivery', tracking_url: 'https://track.test/9', etd: '29 Dec', events: [{ status: 'Picked up', location: 'Lucknow', note: '', at: '2026-12-26T10:00:00.000Z' }] });
    await openStore('/account/orders/DUN-1', { ...signInAs(), EcommStoreOrder: { storeOrder: shipped } });
    expect(await main().findByText('Picked up')).toBeTruthy();
    expect(main().getByRole('link', { name: 'Track with courier' }).getAttribute('href')).toBe('https://track.test/9');
    expect(main().getByText('Puppy food')).toBeTruthy();
  });
});
