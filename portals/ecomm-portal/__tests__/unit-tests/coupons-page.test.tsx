import { describe, expect, it } from 'vitest';
import { fireEvent, screen, waitFor } from '@testing-library/react';

import CouponsPage from '../../src/pages/coupons/CouponsPage';
import OrderMoneyCard from '../../src/pages/orders/order-detail/OrderMoneyCard';
import type { StoreAdminPayment, StoreOrder } from '../../src/pages/orders/queries';
import { renderConsole } from './harness';

const coupon = (over = {}) => ({
  id: 'k', code: 'TEN', description: '', discount_pct: 10, valid_from: null, valid_until: null, max_uses: null, per_user_limit: null, min_order_amount: 0, used_count: 0,
  is_active: true, product_ids: [], show_on_store: false, new_customers_only: false, created_at: '2026-12-20T10:00:00.000Z', __typename: 'Coupon', ...over,
});

describe('store coupons', () => {
  it('say whether they show on the store, and which products they are for', async () => {
    renderConsole(<CouponsPage />, { StoreCouponsTable: { storeCouponsTable: { total: 2, rows: [coupon({ show_on_store: true }), coupon({ id: 'b', code: 'BOWL', product_ids: ['p1'] })], __typename: 'P' } } });
    expect(await screen.findByText('ecommPortal.coupons.shown')).toBeTruthy();
    expect(screen.getByText('ecommPortal.coupons.private')).toBeTruthy();
    expect(screen.getByText('ecommPortal.coupons.wholeStore')).toBeTruthy();
    expect(screen.getByText('ecommPortal.coupons.productCount')).toBeTruthy();
  });

  it('keep what they were saved with when edited', async () => {
    const { asked } = renderConsole(<CouponsPage />, { StoreCouponsTable: { storeCouponsTable: { total: 1, rows: [coupon({ show_on_store: true, new_customers_only: true })], __typename: 'P' } }, StoreSaveCoupon: { storeSaveCoupon: coupon() } });
    fireEvent.click(await screen.findByRole('button', { name: 'shell.a11y.editNamed' }));
    fireEvent.click(screen.getByRole('button', { name: 'shell.common.save' }));
    await waitFor(() => expect(asked('StoreSaveCoupon')).toHaveLength(1));
    expect(asked('StoreSaveCoupon')[0]).toMatchObject({ id: 'k', input: { show_on_store: true, new_customers_only: true, valid_from: null } });
  });

  it('start private and for everyone, until the operator says otherwise', async () => {
    const { asked } = renderConsole(<CouponsPage />, { StoreCouponsTable: { storeCouponsTable: { total: 0, rows: [], __typename: 'P' } }, StoreSaveCoupon: { storeSaveCoupon: coupon() } });
    fireEvent.click(screen.getByRole('button', { name: 'ecommPortal.coupons.add' }));
    fireEvent.change(screen.getByLabelText(/ecommPortal\.coupons\.code/), { target: { value: 'welcome10' } });
    fireEvent.change(screen.getByLabelText(/ecommPortal\.coupons\.discount/), { target: { value: '10' } });
    fireEvent.click(screen.getByRole('switch', { name: 'ecommPortal.coupons.newOnly' }));
    fireEvent.click(screen.getByRole('button', { name: 'shell.common.save' }));
    await waitFor(() => expect(asked('StoreSaveCoupon')).toHaveLength(1));
    expect(asked('StoreSaveCoupon')[0]).toMatchObject({ id: null, input: { code: 'WELCOME10', scope: 'STORE', show_on_store: false, new_customers_only: true, product_ids: [] } });
  });
});

describe('an order’s money', () => {
  it('names what the combos took off', () => {
    const order = { items_total: 537, shipping_charge: 0, total: 537, discount_total: 53, payment_method: 'PREPAID', currency_symbol: '₹' } as StoreOrder;
    const payment = { gateway: 'Razorpay', payment_id: 'p', invoice_no: '', status: 'SUCCESS', coupon_code: '', coupon_discount: 0, combo_discount: 53, coins_redeemed: 0, prepaid_discount: 0, cod_fee: 0, refunded_amount: 0, paid_at: null, total: 484 } as StoreAdminPayment;
    renderConsole(<OrderMoneyCard order={order} payment={payment} />, {});
    expect(screen.getByText('ecommPortal.orders.comboDiscount')).toBeTruthy();
    expect(screen.getAllByText(/53\.00/)).toHaveLength(2);
  });
});
