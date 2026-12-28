import { CouponModel, type ICoupon } from '@modules/finance/coupon/coupon.model';
import { iso } from './store.shared';
import { storeCatalogService } from './store.catalog.service';

const MAX_SHOWN = 12;
const MAX_PRODUCTS = 6;

const inTime = (now: Date) => [
  { $or: [{ valid_from: null }, { valid_from: { $lte: now } }] },
  { $or: [{ valid_until: null }, { valid_until: { $gte: now } }] },
];
const WITH_USES_LEFT = { $or: [{ max_uses: null }, { $expr: { $lt: ['$used_count', '$max_uses'] } }] };

/** A store code a shopper can use today: on, inside its dates, with uses left. */
export const liveCouponFilter = () => ({ scope: 'STORE' as const, is_active: true, $and: [...inTime(new Date()), WITH_USES_LEFT] });

/**
 * The codes the operator chose to show on the store: live today, with uses
 * left, best first. A code kept private (`show_on_store` off) is never listed,
 * but still works for whoever was given it.
 */
export async function storeCoupons() {
  const coupons = await CouponModel.find({ ...liveCouponFilter(), show_on_store: true })
    .sort({ discount_pct: -1, _id: 1 })
    .limit(MAX_SHOWN)
    .lean<ICoupon[]>();
  const shown = await Promise.all(
    coupons.map(async (c) => ({
      code: c.code,
      description: c.description,
      discount_pct: c.discount_pct,
      min_order_amount: c.min_order_amount,
      new_customers_only: c.new_customers_only === true,
      valid_until: iso(c.valid_until),
      for_all_products: c.product_ids.length === 0,
      products: await storeCatalogService.productsByIds(c.product_ids.slice(0, MAX_PRODUCTS).map(String)),
    }))
  );
  // A code for products that have all left the shelf helps nobody.
  return shown.filter((c) => c.for_all_products || c.products.length > 0);
}
