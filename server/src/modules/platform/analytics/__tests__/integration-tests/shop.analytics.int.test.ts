/**
 * Analytics › Pod Shop against a real database: every delivery status an order
 * can be in, orders still on their way after a failed attempt, and the delivery
 * time read from the moment stamped on the order.
 */
import { Types } from 'mongoose';
import { FULFILMENT_STATUSES, ProductOrderModel } from '@modules/commerce/productOrder/productOrder.model';
import { shopAnalytics } from '../../entity/shop.analytics';
import { resolveWindow } from '../../entity/window';
import type { EntityAnalyticsSections } from '../../entity/shapes';

const DAY = 86_400_000;
const NOW = new Date();
const window = resolveWindow(30, NOW);
const ago = (days: number) => new Date(NOW.getTime() - days * DAY);

let serial = 0;
const order = (fulfilment_status: string, over: Record<string, unknown> = {}) => {
  serial += 1;
  return {
    order_no: `ORD-${serial}`,
    payment_id: `PAY-${serial}`,
    pod_id: null,
    channel: 'POD_SHOP',
    payment_method: 'PREPAID',
    fulfilment_method: 'SHIP',
    fulfilment_status,
    total: 100,
    discount_total: 0,
    cancelled_at: null,
    tracking_events: [],
    line_items: [{ product_id: new Types.ObjectId(), name: 'Mug', qty: 1, gross: 100 }],
    created_at: ago(10),
    updated_at: ago(1),
    ...over,
  };
};

const kpi = (page: EntityAnalyticsSections, key: string) => page.kpis.find((k) => k.key === key);
const slices = (page: EntityAnalyticsSections, key: string) =>
  Object.fromEntries(page.breakdowns.find((b) => b.key === key)?.slices.map((s) => [s.key, s.value]) ?? []);

describe('shopAnalytics', () => {
  it('counts orders by every delivery status, and only unfinished ones as in progress', async () => {
    await ProductOrderModel.collection.insertMany([
      order('SHIPPED'),
      order('NDR'),
      order('RTO'),
      order('RTO_DELIVERED'),
      order('LOST'),
      order('CANCELLED', { cancelled_at: ago(2) }),
      // The pet store's, and an order from the period before.
      order('NDR', { channel: 'PET_STORE' }),
      order('DELIVERED', { created_at: ago(40), updated_at: ago(35) }),
    ]);
    const page = await shopAnalytics(window);

    const counts = slices(page, 'shop_fulfilment_status');
    expect(Object.keys(counts)).toEqual(FULFILMENT_STATUSES);
    expect(counts).toMatchObject({ SHIPPED: 1, NDR: 1, RTO: 1, RTO_DELIVERED: 1, LOST: 1, CANCELLED: 1, DELIVERED: 0 });
    // Shipped, and the failed attempt waiting for another.
    expect(kpi(page, 'shop_open_orders')).toMatchObject({ value: 2, previous: null });
    expect(kpi(page, 'shop_orders')).toMatchObject({ value: 6, previous: 1 });
  });

  it('times a delivery by its stamp, then its tracking event, then its last update', async () => {
    await ProductOrderModel.collection.insertMany([
      order('DELIVERED', { delivered_at: ago(8), tracking_events: [{ status: 'Delivered', at: ago(2) }] }),
      order('DELIVERED', {
        delivered_at: null,
        tracking_events: [
          { status: 'In transit', at: ago(9) },
          { status: 'Delivered', at: ago(6) },
        ],
      }),
      order('PICKED_UP', { fulfilment_method: 'PICKUP', updated_at: ago(4) }),
    ]);
    const page = await shopAnalytics(window);

    // 2, 4 and 6 days.
    expect(kpi(page, 'shop_fulfilment_days')).toMatchObject({ value: 4, previous: 0, format: 'DAYS' });
  });

  it('reads zero with no orders', async () => {
    const page = await shopAnalytics(window);

    expect(page.kpis.every((k) => k.value === 0)).toBe(true);
    expect(page.leaderboard?.rows).toEqual([]);
  });
});
