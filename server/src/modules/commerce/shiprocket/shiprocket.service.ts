import { Types } from 'mongoose';
import { logs } from '@observability/log';
import { isShiprocketConfigured, getServiceability } from './shiprocket.gateway';
import { getBrandShiprocketAccount, type ShiprocketAccount } from './shiprocket.account';
import { withShiprocketAccount } from './shiprocket.client';
import { createShipment } from './shiprocket.shipment';
import { buildParcel, type ParcelLine } from './shiprocket.parcel';
import { effectiveDims } from '@modules/venues/inventory/inventory.packaging';
import { applyWebhookEvent, refreshTracking } from './shiprocket.tracking';
import type { IProductOrder } from '@modules/commerce/productOrder/productOrder.model';
import { InventoryProductModel } from '@modules/venues/inventory/inventory.model';
import { BrandPickupLocationModel } from '@modules/venues/brandPickupLocation/brandPickupLocation.model';
import { PodModel } from '@modules/pods/pod/pod.model';
import { roundAmount as round2 } from '@utils/money';
import { brandPoliciesOf } from '@modules/commerce/podShopPolicy/podShopPolicy.lookup';

export interface ShipQuoteLine {
  /** The pod this shipment group belongs to ('' when the cart line had no pod). */
  pod_id: string;
  warehouse_id: string;
  pickup_pincode: string;
  courier_name: string;
  charge: number;
  quoted: boolean;
  /** True when this (pod, warehouse) group ships free: the brand's minimum or every line's product threshold was met, or the brand charges nothing. */
  free: boolean;
  /** The courier's expected delivery date for this shipment, as it words it; '' when no courier dated it. */
  etd: string;
}

/** A courier can answer a day count instead of a date; only a date is shown as one. */
const datedEtd = (etd: string): string =>
  Number.isNaN(Number(etd)) ? etd.trim() : '';

export interface ShipQuote {
  total: number;
  breakup: ShipQuoteLine[];
  all_quoted: boolean;
}

interface ShipGroup {
  pod_id: string;
  warehouse_id: string;
  parcel_lines: ParcelLine[];
  manual: number;
  free: boolean;
  /** Goods value in the parcel, and whose goods they are — what a brand's own delivery rule reads. */
  goods: number;
  brands: Set<string>;
  /** The brand's flat fee per parcel; null when it has set none. */
  flat_fee: number | null;
}

interface CartLineSelection {
  pod_id: string;
  product_id: string;
  variant_id: string;
  quantity: number;
}

type CartItem = {
  product_id: string;
  quantity: number;
  variant_id?: string | null;
  pod_id?: string | null;
};

/** Merge raw cart items into pod+product+variant lines (duplicate rows summed),
 * bucketed per (pod, product) — the granularity of the free-delivery rule.
 * Lines never merge across pods: each pod ships (and is charged) separately. */
function mergeLinesByPodProduct(items: CartItem[]): Map<string, CartLineSelection[]> {
  const merged = new Map<string, CartLineSelection>();
  for (const item of items) {
    const quantity = Number(item.quantity || 0);
    if (quantity <= 0) continue;
    const podId = item.pod_id ? String(item.pod_id) : '';
    const productId = String(item.product_id);
    const variantId = item.variant_id ? String(item.variant_id) : '';
    const key = `${podId}|${productId}|${variantId}`;
    const row = merged.get(key) ?? { pod_id: podId, product_id: productId, variant_id: variantId, quantity: 0 };
    row.quantity += quantity;
    merged.set(key, row);
  }
  const byPodProduct = new Map<string, CartLineSelection[]>();
  for (const row of merged.values()) {
    const key = `${row.pod_id}|${row.product_id}`;
    const rows = byPodProduct.get(key) ?? [];
    rows.push(row);
    byPodProduct.set(key, rows);
  }
  return byPodProduct;
}

/** Snapshot unit costs from the referenced pods' product_requests, keyed
 * `pod|product`. The checkout charges non-variant lines from this snapshot, so
 * free-delivery qualification must price from the same basis. */
async function loadSnapshotUnitCosts(podIds: string[]): Promise<Map<string, number>> {
  const valid = [...new Set(podIds)].filter((id) => id && Types.ObjectId.isValid(id));
  if (valid.length === 0) return new Map();
  const pods = await PodModel.find({ _id: { $in: valid } }).select('product_requests').lean();
  const map = new Map<string, number>();
  for (const pod of pods) {
    for (const req of (pod as any).product_requests ?? []) {
      const cost = Number(req?.unit_cost);
      if (Number.isFinite(cost)) map.set(`${String(pod._id)}|${String(req.product_id)}`, cost);
    }
  }
  return map;
}

/** The chosen variant of a product — null for a non-variant line, and null for
 * a stale cart line naming a variant the product no longer carries. The
 * `variants` path is a schema array defaulting to `[]` and is always selected,
 * so it never needs a nullish guard of its own. */
const findVariant = (product: any, variantId: string) =>
  variantId ? (product.variants.find((v: any) => String(v._id) === variantId) ?? null) : null;

/** The parcel lines of one product's cart lines — every unit with its own
 * packaging, the variant's own values falling back to the product's
 * (`effectiveDims`, the same rule the order lines are built with). Quoting on
 * these is what makes the quote the parcel the booking will declare: a courier
 * bills the box's volumetric weight, not only what the scale reads. */
function productParcelLines(product: any, lines: CartLineSelection[]): ParcelLine[] {
  return lines.map((line) => ({
    qty: line.quantity,
    ...effectiveDims(product, findVariant(product, line.variant_id)),
  }));
}

/** What one unit costs at checkout: the chosen variant's live unit_cost, else
 * the pod snapshot's (live product price only when no snapshot exists). */
function lineUnitCost(product: { unit_cost?: unknown; variants?: unknown }, line: CartLineSelection, snapshotUnitCost: number | undefined): number {
  const variant = findVariant(product, line.variant_id);
  return Number(variant ? variant.unit_cost : (snapshotUnitCost ?? product.unit_cost));
}

/** Free-delivery rule (per cart line): a line qualifies when its goods value
 * (qty × unit price) meets the product's free_delivery_above threshold. No
 * threshold = never qualifies. */
function productLinesQualifyFree(
  product: any,
  lines: CartLineSelection[],
  snapshotUnitCost: number | undefined,
): boolean {
  const threshold = product.free_delivery_above;
  if (threshold === null || threshold === undefined) return false;
  return lines.every((line) => lineUnitCost(product, line, snapshotUnitCost) * line.quantity >= Number(threshold));
}

/** Bucket only SHIPROCKET-delivered products by (pod, warehouse), accumulating
 * the parcel's lines and the manual delivery-charge fallback. Each pod ships
 * separately even from a shared warehouse — one group per physical shipment.
 * Weight scales with quantity; the manual charge is a flat per-shipment fee, so
 * a bucket takes the highest product delivery_charge (one courier pickup,
 * charged once). A bucket is free only while EVERY line in it meets its
 * free-delivery threshold. */
function buildShipGroups(
  products: any[],
  linesByPodProduct: Map<string, CartLineSelection[]>,
  snapshotUnitCosts: Map<string, number>,
): Map<string, ShipGroup> {
  const productById = new Map<string, any>(products.map((p: any) => [String(p._id), p]));
  const groups = new Map<string, ShipGroup>();
  for (const lines of linesByPodProduct.values()) {
    const { pod_id: podId, product_id: productId } = lines[0];
    const product = productById.get(productId);
    if (product?.delivery_target !== 'SHIPROCKET') continue;
    const warehouseId = product.pickup_location_id ? String(product.pickup_location_id) : '';
    const key = `${podId}|${warehouseId}`;
    const group: ShipGroup =
      groups.get(key) ??
      { pod_id: podId, warehouse_id: warehouseId, parcel_lines: [], manual: 0, free: true, goods: 0, brands: new Set(), flat_fee: null };
    const snapshot = snapshotUnitCosts.get(`${podId}|${productId}`);
    group.parcel_lines.push(...productParcelLines(product, lines));
    group.manual = Math.max(group.manual, Number(product.delivery_charge || 0));
    group.free = group.free && productLinesQualifyFree(product, lines, snapshot);
    group.goods = round2(group.goods + lines.reduce((sum, line) => sum + lineUnitCost(product, line, snapshot) * line.quantity, 0));
    group.brands.add(String(product.brand_id ?? ''));
    groups.set(key, group);
  }
  return groups;
}

/** A brand's own delivery rule replaces the product's for a parcel holding only
 * that brand's goods. A parcel of mixed brands, or a brand with nothing set, is
 * charged as before. */
async function applyBrandDeliveryRules(groups: Map<string, ShipGroup>): Promise<void> {
  const policies = await brandPoliciesOf([...groups.values()].flatMap((group) => [...group.brands]));
  for (const group of groups.values()) {
    const policy = group.brands.size === 1 ? policies.get([...group.brands][0]) : undefined;
    if (!policy) continue;
    if (policy.free_delivery_min !== null) group.free = group.goods >= policy.free_delivery_min;
    group.flat_fee = policy.delivery_fee;
  }
}

/** The account a group is rated on, and whether a live rate can be asked for at all. */
interface Rating {
  account: ShiprocketAccount | null;
  configured: boolean;
}

/** A brand's rating account. One whose account cannot be resolved is quoted at
 * its manual charge — never rated on another business's account. */
async function brandRating(brandId: string, platformConfigured: boolean): Promise<Rating> {
  try {
    const account = await getBrandShiprocketAccount(brandId);
    return { account, configured: account !== null || platformConfigured };
  } catch (error) {
    logs.server.warn('shiprocket', 'quoteShipping', {
      msg: 'brand shipping account unavailable; using the manual delivery charge',
      brand_id: brandId,
      reason: (error as Error).message,
    });
    return { account: null, configured: false };
  }
}

/** Quote one (pod, warehouse) bucket: free when it qualified, else the brand's
 * flat fee, else the live ShipRocket rate, else the manual charge. */
async function quoteShipGroup(
  group: ShipGroup,
  pickupPincode: string,
  deliveryPincode: string,
  configured: boolean,
): Promise<ShipQuoteLine> {
  if (group.free) {
    // Every line met its product's free-delivery threshold — no rate lookup.
    return {
      pod_id: group.pod_id,
      warehouse_id: group.warehouse_id,
      pickup_pincode: pickupPincode,
      courier_name: '',
      charge: 0,
      quoted: true,
      free: true,
      etd: '',
    };
  }
  if (group.flat_fee !== null) {
    return {
      pod_id: group.pod_id,
      warehouse_id: group.warehouse_id,
      pickup_pincode: pickupPincode,
      courier_name: '',
      charge: round2(group.flat_fee),
      quoted: true,
      free: group.flat_fee === 0,
      etd: '',
    };
  }
  const fallback: ShipQuoteLine = {
    pod_id: group.pod_id,
    warehouse_id: group.warehouse_id,
    pickup_pincode: pickupPincode,
    courier_name: '',
    charge: round2(group.manual),
    quoted: false,
    free: false,
    etd: '',
  };
  if (!configured || !pickupPincode || !deliveryPincode) return fallback;
  try {
    const parcel = buildParcel(group.parcel_lines);
    const quote = await getServiceability({
      pickupPincode,
      deliveryPincode,
      weightKg: Math.max(0.1, parcel.weight_kg),
      lengthCm: parcel.length_cm,
      breadthCm: parcel.breadth_cm,
      heightCm: parcel.height_cm,
    });
    if (!quote) return fallback;
    return {
      pod_id: group.pod_id,
      warehouse_id: group.warehouse_id,
      pickup_pincode: pickupPincode,
      courier_name: quote.courier_name,
      charge: round2(quote.freight_charge),
      quoted: true,
      free: false,
      etd: datedEtd(quote.etd),
    };
  } catch (error) {
    logs.server.error('shiprocket', 'quoteShipping', {
      error,
      msg: 'serviceability lookup failed; using manual delivery charge',
      pickup_pincode: pickupPincode,
      delivery_pincode: deliveryPincode,
    });
    return fallback;
  }
}

export const shiprocketService = {
  /**
   * Estimate the delivery charge for a product cart: only SHIPROCKET-delivered
   * products count, grouped by (pod, Duncit warehouse) — each group → one future
   * SHIP order/shipment, so pods never share a quote line even from the same
   * warehouse. Each group is quoted live from ShipRocket, falling back to the
   * product's manual `delivery_charge` when ShipRocket can't rate it. The result
   * is authoritative — the checkout charges exactly this total.
   */
  async quoteShipping(items: CartItem[], deliveryPincode: string): Promise<ShipQuote> {
    const linesByPodProduct = mergeLinesByPodProduct(items);
    const rows = [...linesByPodProduct.values()].flat();
    const productIds = [...new Set(rows.map((r) => r.product_id))].filter((id) => Types.ObjectId.isValid(id));
    if (productIds.length === 0) return { total: 0, breakup: [], all_quoted: true };

    const products = await InventoryProductModel.find({ _id: { $in: productIds } }).select(
      'pickup_location_id delivery_target delivery_charge weight_kg length_cm breadth_cm height_cm free_delivery_above unit_cost variants brand_id',
    );
    const snapshotUnitCosts = await loadSnapshotUnitCosts(rows.map((r) => r.pod_id));
    const groups = buildShipGroups(products, linesByPodProduct, snapshotUnitCosts);
    if (groups.size === 0) return { total: 0, breakup: [], all_quoted: true };
    await applyBrandDeliveryRules(groups);

    const warehouseIds = [
      ...new Set([...groups.values()].map((g) => g.warehouse_id)),
    ].filter((id) => id && Types.ObjectId.isValid(id));
    const warehouses = await BrandPickupLocationModel.find({ _id: { $in: warehouseIds } }).select('pincode brand_id');
    const pincodeByWarehouse = new Map(warehouses.map((w) => [String(w._id), String(w.pincode)]));
    const brandByWarehouse = new Map(warehouses.map((w) => [String(w._id), w.brand_id ? String(w.brand_id) : '']));
    const platformConfigured = await isShiprocketConfigured();
    // A brand's warehouse is rated on the account the brand ships on (its own,
    // or Duncit's courier); a Duncit warehouse on the Tech portal's. Resolved
    // once per brand, not per group.
    const ratingByBrand = new Map<string, Rating>();
    const ratingFor = async (brandId: string): Promise<Rating> => {
      if (!brandId) return { account: null, configured: platformConfigured };
      const known = ratingByBrand.get(brandId);
      if (known) return known;
      const rating = await brandRating(brandId, platformConfigured);
      ratingByBrand.set(brandId, rating);
      return rating;
    };

    const breakup: ShipQuoteLine[] = [];
    for (const group of groups.values()) {
      const pincode = pincodeByWarehouse.get(group.warehouse_id) ?? '';
      const { account, configured } = await ratingFor(brandByWarehouse.get(group.warehouse_id) ?? '');
      breakup.push(
        await withShiprocketAccount(account, () => quoteShipGroup(group, pincode, deliveryPincode, configured)),
      );
    }
    return {
      total: round2(breakup.reduce((sum, line) => sum + line.charge, 0)),
      breakup,
      all_quoted: breakup.every((line) => line.quoted),
    };
  },

  /** Book the shipment (or resume a half-booked one): order, courier + AWB, pickup. Never throws. */
  createShipment: (order: IProductOrder, courierId?: string | null) => createShipment(order, courierId),

  /** Pull the latest tracking from ShipRocket and persist it. */
  refreshTracking: (order: IProductOrder) => refreshTracking(order),

  /** Apply an inbound ShipRocket webhook to the matching order or return. */
  applyWebhookEvent: (payload: Record<string, any>) => applyWebhookEvent(payload),
};
