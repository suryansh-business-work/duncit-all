import { GraphQLError } from 'graphql';
import { logs } from '@observability/log';
import { InventoryProductModel } from '@modules/venues/inventory/inventory.model';
import { StoreProductModel } from '@modules/commerce/store/storeProduct.model';
import { EcommBrandModel } from '@modules/venues/ecommBrand/ecommBrand.model';
import { getGstRegistration, sellerGstPct } from '@modules/finance/finance/gstRegistration';
import { PACKAGING_LIMITS } from '@modules/venues/inventory/inventory.packaging';
import type { IProductOrder } from '@modules/commerce/productOrder/productOrder.model';
import { getBrandShiprocketAccount, getShiprocketAccount, type ShiprocketAccount } from './shiprocket.account';
import { addressProblems } from './shiprocket.address';
import { hasShiprocketAccount, isSandboxCall, shiprocketError, withShiprocketAccount, type Json } from './shiprocket.client';
import {
  assignAwb,
  couriersForOrder,
  createOrderAdhoc,
  fetchDocumentPdf,
  findOrderByChannelId,
  generateLabel,
  generatePickup,
  manifestFor,
  printInvoice,
  walletBalance,
  type AdhocOrderResult,
  type AwbResult,
  type CourierOption,
} from './shiprocket.gateway';
import { buildParcel, withWeights, type Parcel, type ParcelDims } from './shiprocket.parcel';

/**
 * Getting one order onto a courier, in three steps that each pick up where the
 * last attempt stopped:
 *
 *   1. book   — `/orders/create/adhoc` (idempotent on our order number)
 *   2. courier — choose one (the operator's pick, else ShipRocket's
 *                recommendation), check the wallet can pay for it, assign the AWB
 *   3. pickup — `/courier/generate/pickup`
 *
 * A step that fails leaves a readable `last_error` and the order where it was;
 * the order page's Retry runs the pipeline again and it resumes. An order is
 * FAILED only while no AWB exists. A wallet too low to pay is not a failure —
 * the order waits in AWAITING_SHIPMENT with a LOW_WALLET alert, whether we read
 * the balance first or ShipRocket refuses the AWB for it.
 *
 * Only the three calls above actually book. The two that merely inform —
 * looking for a booking a lost answer may have left behind, and reading the
 * wallet — are never allowed to stop an order: a ShipRocket account whose API
 * user may not read its orders list or its billing still ships.
 */

const bad = (message: string): never => {
  throw new GraphQLError(message, { extensions: { code: 'BAD_USER_INPUT' } });
};

const addEvent = (order: IProductOrder, status: string, note: string) => {
  order.tracking_events.push({ status, code: 0, location: '', note, at: new Date() } as any);
};

const lineLabel = (line: { name: string; variant_label?: string }) =>
  line.variant_label ? `${line.name} (${line.variant_label})` : line.name;

/**
 * The ship-to address as the courier check reads it. Read field by field: the
 * order's address is a Mongoose subdocument, and spreading one copies none of
 * its fields — every address would read as empty and every booking refused.
 */
const shipToOf = (order: IProductOrder) => {
  const a = order.shipping_address;
  return {
    line1: a?.line1,
    city: a?.city,
    state: a?.state,
    pincode: a?.pincode,
    country: a?.country,
    phone: a?.phone || order.buyer_phone,
  };
};

const complete = (d: ParcelDims) =>
  d.weight_kg >= PACKAGING_LIMITS.minWeightKg &&
  d.length_cm >= PACKAGING_LIMITS.minSideCm &&
  d.breadth_cm >= PACKAGING_LIMITS.minSideCm &&
  d.height_cm >= PACKAGING_LIMITS.minSideCm;

/** The parcel we will declare: the operator's override, else the lines packed together (buildParcel). */
export function parcelFor(order: IProductOrder): Parcel {
  if (order.parcel?.source === 'OVERRIDE') return withWeights(order.parcel);
  return buildParcel(
    order.line_items.map((l) => ({
      qty: l.qty,
      weight_kg: l.weight_kg,
      length_cm: l.length_cm,
      breadth_cm: l.breadth_cm,
      height_cm: l.height_cm,
    }))
  );
}

/** Refuse to declare a parcel we know is wrong — naming the items without packaging. */
function assertParcel(order: IProductOrder, parcel: Parcel) {
  if (order.parcel?.source === 'OVERRIDE') {
    if (!complete(parcel)) throw shiprocketError('The parcel set on this order is incomplete — enter its weight, length, breadth and height');
    return;
  }
  const missing = order.line_items.filter((l) => !complete(l)).map(lineLabel);
  if (missing.length > 0) {
    throw shiprocketError(
      `Packaging is missing for ${missing.join(', ')} — add it on the product, or set the parcel on this order, then retry`
    );
  }
}

/**
 * The account an order is booked on: the account its brand ships on (its own,
 * or Duncit's courier); a Duncit-owned order on the Tech portal's. Throws when the
 * brand's account cannot be resolved. Every ShipRocket call for the order runs inside
 * `withShiprocketAccount(accountForOrder(order), …)`.
 */
export const accountForOrder = (order: IProductOrder): Promise<ShiprocketAccount | null> => {
  // An order is one (pod, warehouse) group, so its lines share a brand; a
  // Duncit-owned line has none and books on the Tech portal's account.
  const brandId = order.line_items.find((line) => line.brand_id)?.brand_id ?? null;
  return getBrandShiprocketAccount(brandId);
};

/** Documents cover several orders at once; they must all be on ONE account. */
export async function accountForOrders(orders: IProductOrder[]): Promise<ShiprocketAccount | null> {
  const accounts = await Promise.all(orders.map(accountForOrder));
  const keys = new Set(accounts.map((a) => a?.sessionKey ?? ''));
  if (keys.size > 1) bad('Select orders of one brand at a time — each brand ships on its own ShipRocket account');
  return accounts[0] ?? null;
}

/** The ShipRocket pickup nickname: the order's warehouse, else the account's default. Never guessed. */
async function pickupFor(order: IProductOrder): Promise<string> {
  if (order.pickup_location_id) return order.pickup_location_id;
  const account = (await accountForOrder(order)) ?? (await getShiprocketAccount());
  if (account?.pickupLocation) return account.pickupLocation;
  throw shiprocketError(
    'This order has no pickup address — give the product a pickup address, or set a default pickup nickname on the account'
  );
}

/** What the invoice ShipRocket prints needs per item: the HSN code and the GST rate. */
interface TaxFacts {
  hsn: string;
  tax: number;
}

/**
 * The GSTIN the seller of an order invoices under: the brand's own, or Duncit's
 * while its registration is on for a Duncit-owned order. Blank means the seller
 * may not charge GST (CGST Act s.32). An order's lines share one brand.
 */
async function sellerGstin(order: IProductOrder): Promise<string> {
  const brandId = order.line_items.find((line) => line.brand_id)?.brand_id;
  if (brandId) {
    const brand = await EcommBrandModel.findById(brandId).select('gstin').lean();
    return brand?.gstin ?? '';
  }
  const duncit = await getGstRegistration();
  return duncit.registered ? duncit.gstin : '';
}

async function taxByProduct(order: IProductOrder): Promise<Map<string, TaxFacts>> {
  // The pet store sells from its own catalogue; the pod shop from the inventory.
  const ids = { _id: { $in: order.line_items.map((l) => l.product_id) } };
  if (order.channel === 'PET_STORE') {
    const items = await StoreProductModel.find(ids).select('hsn_code').lean();
    return new Map(items.map((p) => [String(p._id), { hsn: p.hsn_code ?? '', tax: 0 }]));
  }
  const [products, gstin] = await Promise.all([
    InventoryProductModel.find(ids).select('hsn_code tax_percent').lean(),
    sellerGstin(order),
  ]);
  return new Map(
    products.map((p) => [String(p._id), { hsn: p.hsn_code ?? '', tax: sellerGstPct(p.tax_percent, gstin) }])
  );
}

function adhocPayload(order: IProductOrder, pickup: string, parcel: Parcel, facts: Map<string, TaxFacts>): Json {
  const addr = (order.shipping_address ?? {}) as unknown as Record<string, string>;
  const [first = 'Customer', ...rest] = String(addr.name || order.buyer_name).trim().split(/\s+/);
  return {
    order_id: order.order_no,
    order_date: order.created_at.toISOString().slice(0, 10),
    pickup_location: pickup,
    billing_customer_name: first,
    billing_last_name: rest.join(' ') || '.',
    billing_address: addr.line1,
    billing_address_2: [addr.line2, addr.landmark].filter(Boolean).join(', '),
    billing_city: addr.city,
    billing_pincode: addr.pincode,
    billing_state: addr.state,
    billing_country: addr.country || 'India',
    billing_email: addr.email || order.buyer_email,
    billing_phone: String(addr.phone || order.buyer_phone || '').replaceAll(/\D/g, '').slice(-10),
    shipping_is_billing: true,
    order_items: order.line_items.map((l) => ({
      name: l.variant_label ? `${l.name} - ${l.variant_label}` : l.name,
      sku: l.variant_sku || l.sku || l.name,
      units: l.qty,
      selling_price: l.unit_cost,
      hsn: facts.get(String(l.product_id))?.hsn ?? '',
      tax: facts.get(String(l.product_id))?.tax ?? 0,
    })),
    // COD: the courier collects this order's share of the bill at the door.
    payment_method: order.payment_method === 'COD' ? 'COD' : 'Prepaid',
    sub_total: order.payment_method === 'COD' ? order.cod_amount : order.items_total,
    length: parcel.length_cm,
    breadth: parcel.breadth_cm,
    height: parcel.height_cm,
    weight: parcel.weight_kg,
  };
}

/**
 * The ShipRocket order our order number already carries. This lookup is what
 * makes a retry safe when an earlier create reached ShipRocket but its answer
 * never came back — so once a create has been sent it has to succeed. Before
 * the first one there is nothing to find, and an account that refuses the
 * orders list must still be able to book.
 */
async function bookedAlready(order: IProductOrder): Promise<AdhocOrderResult | null> {
  try {
    return await findOrderByChannelId(order.order_no);
  } catch (error) {
    if (order.shiprocket.create_attempted_at) throw error;
    logs.server.warn('shiprocket', 'findOrder', { order_no: order.order_no, msg: (error as Error).message });
    return null;
  }
}

/** The create, stamped before it is sent so a lost answer is looked for next time. */
async function createOrder(order: IProductOrder, pickup: string, parcel: Parcel): Promise<AdhocOrderResult> {
  order.shiprocket.create_attempted_at = new Date();
  await order.save();
  return createOrderAdhoc(adhocPayload(order, pickup, parcel, await taxByProduct(order)));
}

/** Step 1 — the ShipRocket order. Re-uses one a lost answer already created. */
async function book(order: IProductOrder) {
  if (order.shiprocket.order_id) return;
  const problems = addressProblems(shipToOf(order));
  if (problems.length > 0) {
    throw shiprocketError(`The ship-to address needs ${problems.join(' and ')} — correct it on this order, then retry`);
  }
  const parcel = parcelFor(order);
  assertParcel(order, parcel);
  const pickup = await pickupFor(order);
  const booked = (await bookedAlready(order)) ?? (await createOrder(order, pickup, parcel));
  order.pickup_location_id = pickup;
  order.shiprocket.order_id = booked.order_id;
  order.shiprocket.shipment_id = booked.shipment_id;
  // Recorded on the order: a sandbox booking is a test, and every console says so.
  order.shiprocket.sandbox = await isSandboxCall();
  order.parcel = { ...parcel, source: order.parcel?.source ?? 'AUTO', sent_at: new Date() };
  order.fulfilment_status = 'AWAITING_SHIPMENT';
  const where = order.shiprocket.sandbox ? 'ShipRocket SANDBOX (test) order' : 'ShipRocket order';
  addEvent(order, 'AWAITING_SHIPMENT', `${where} ${booked.order_id} created`);
}

/**
 * The courier booked when nobody picked one: the cheapest, because that is the
 * rate the checkout quoted (`getServiceability`) and the buyer paid. Booking
 * ShipRocket's "recommended" one instead debited the wallet more than the
 * delivery charge collected. On a tie the recommended courier wins.
 */
export const cheapestCourier = (options: CourierOption[]): CourierOption =>
  options.reduce((best, o) => (o.rate < best.rate || (o.rate === best.rate && o.recommended) ? o : best), options[0]);

async function pickCourier(order: IProductOrder, courierId?: string | null): Promise<CourierOption> {
  const options = await couriersForOrder(order.shiprocket.order_id);
  if (options.length === 0) throw shiprocketError('No courier can carry this shipment right now — check the pincode and parcel, then retry');
  if (!courierId) return cheapestCourier(options);
  return options.find((o) => o.courier_company_id === courierId) ?? bad('That courier is no longer offered for this shipment — pick another');
}

/** ShipRocket's ways of saying the wallet cannot pay for this AWB. */
const LOW_BALANCE = /(insufficient|low)\s+(wallet\s+)?(balance|funds)|recharge/i;

/** The wallet, or null when ShipRocket would not tell us — the guard is a courtesy, not the gate. */
export async function walletOrNull(): Promise<number | null> {
  try {
    return await walletBalance();
  } catch (error) {
    logs.server.warn('shiprocket', 'walletBalance', { msg: (error as Error).message });
    return null;
  }
}

/** The AWB, or null when ShipRocket refused it over the wallet — an alert, not a failure. */
export async function awbFor(shipmentId: string, courierId: string): Promise<AwbResult | null> {
  try {
    return await assignAwb(shipmentId, courierId);
  } catch (error) {
    if (!LOW_BALANCE.test((error as Error).message)) throw error;
    return null;
  }
}

/** The order waits in AWAITING_SHIPMENT until the wallet is recharged and someone retries. */
function lowWallet(order: IProductOrder, courier: CourierOption, balance: number | null) {
  const has = balance === null ? '' : `The ShipRocket wallet has ₹${balance}; `;
  order.fulfilment_status = 'AWAITING_SHIPMENT';
  order.shiprocket.alert = 'LOW_WALLET';
  order.shiprocket.alert_message = `${has}${courier.courier_name} costs about ₹${courier.rate}. Recharge the wallet, then retry.`;
}

/** Step 2 — courier + AWB. Answers false when the wallet cannot pay, so the pipeline stops without failing. */
async function assignCourier(order: IProductOrder, courierId?: string | null): Promise<boolean> {
  if (order.shiprocket.awb) return true;
  const courier = await pickCourier(order, courierId);
  const balance = await walletOrNull();
  if (balance !== null && balance < courier.rate) {
    lowWallet(order, courier, balance);
    return false;
  }
  const awb = await awbFor(order.shiprocket.shipment_id, courier.courier_company_id);
  if (!awb) {
    lowWallet(order, courier, balance);
    return false;
  }
  order.shiprocket.awb = awb.awb;
  order.shiprocket.courier_name = awb.courier_name || courier.courier_name;
  order.shiprocket.courier_company_id = awb.courier_company_id || courier.courier_company_id;
  if (awb.label_url) order.shiprocket.label_url = awb.label_url;
  order.shiprocket.etd = courier.etd;
  order.shiprocket.alert = '';
  order.shiprocket.alert_message = '';
  order.fulfilment_status = 'AWB_ASSIGNED';
  addEvent(order, 'AWB_ASSIGNED', `AWB ${awb.awb} with ${order.shiprocket.courier_name}`);
  return true;
}

/** Step 3 — the courier collects. ShipRocket's own auto-pickup may have queued it already. */
async function schedulePickup(order: IProductOrder) {
  if (order.shiprocket.pickup_token || !order.shiprocket.awb) return;
  try {
    const pickup = await generatePickup(order.shiprocket.shipment_id);
    order.shiprocket.pickup_token = pickup.token || 'SCHEDULED';
    order.shiprocket.pickup_scheduled_date = pickup.scheduled_date;
  } catch (error) {
    if (!/already/i.test((error as Error).message)) throw error;
    order.shiprocket.pickup_token = 'SCHEDULED';
  }
  order.fulfilment_status = 'PICKUP_SCHEDULED';
  addEvent(order, 'PICKUP_SCHEDULED', order.shiprocket.pickup_scheduled_date ? `Pickup on ${order.shiprocket.pickup_scheduled_date}` : 'Pickup requested');
}

/**
 * Run (or resume) the pipeline for a SHIP order. Never throws: a paid
 * checkout must not fail on a courier hiccup — the reason lands on the order.
 */
export async function createShipment(order: IProductOrder, courierId?: string | null): Promise<IProductOrder> {
  if (order.fulfilment_method !== 'SHIP' || order.cancelled_at) return order;
  let account: ShiprocketAccount | null;
  try {
    account = await accountForOrder(order);
  } catch (error) {
    // The brand's shipping account cannot be resolved: the order says what to
    // fix rather than booking on another business's account.
    return recordBookingFailure(order, error);
  }
  return withShiprocketAccount(account, () => bookOnAccount(order, courierId));
}

async function recordBookingFailure(order: IProductOrder, error: unknown): Promise<IProductOrder> {
  order.last_error = (error as Error).message;
  if (!order.shiprocket.awb) order.fulfilment_status = 'FAILED';
  logs.server.warn('shiprocket', 'createShipment', { order_no: order.order_no, msg: order.last_error });
  order.shiprocket.last_synced_at = new Date();
  await order.save();
  return order;
}

async function bookOnAccount(order: IProductOrder, courierId?: string | null): Promise<IProductOrder> {
  if (!(await hasShiprocketAccount())) return order;
  try {
    await book(order);
    await order.save();
    if (await assignCourier(order, courierId)) {
      await order.save();
      await schedulePickup(order);
    }
    order.last_error = '';
  } catch (error) {
    return recordBookingFailure(order, error);
  }
  order.shiprocket.last_synced_at = new Date();
  await order.save();
  return order;
}

/** The couriers an operator can choose from, once the ShipRocket order exists. */
export async function courierChoices(order: IProductOrder): Promise<CourierOption[]> {
  if (!order.shiprocket.order_id) bad('Create the shipment first — couriers are offered for a booked order');
  return withShiprocketAccount(await accountForOrder(order), () => couriersForOrder(order.shiprocket.order_id));
}

/** An operator's parcel, used instead of the computed one when the shipment is created. */
export function setParcelOverride(order: IProductOrder, dims: ParcelDims) {
  if (order.shiprocket.order_id) bad('The shipment is already booked — its parcel was sent with it');
  const parcel = withWeights(dims);
  if (!complete(parcel)) bad(`Enter a weight of at least ${PACKAGING_LIMITS.minWeightKg} kg and every side of at least ${PACKAGING_LIMITS.minSideCm} cm`);
  if (parcel.weight_kg > PACKAGING_LIMITS.maxWeightKg) bad(`A parcel can weigh at most ${PACKAGING_LIMITS.maxWeightKg} kg`);
  order.parcel = { ...parcel, source: 'OVERRIDE', sent_at: null };
}

/** Drop an override so the computed parcel is used again. */
export function clearParcelOverride(order: IProductOrder) {
  if (order.shiprocket.order_id) bad('The shipment is already booked — its parcel was sent with it');
  order.parcel = null;
}

const isoOrNull = (d: Date | null | undefined) => (d ? new Date(d).toISOString() : null);

/** The operator's view of an order's shipment — what the ecomm portal's order page works from. */
export function shipmentView(order: IProductOrder) {
  const sent = !!order.parcel?.sent_at;
  const parcel = sent ? order.parcel! : { ...parcelFor(order), source: order.parcel?.source ?? 'AUTO', sent_at: null };
  return {
    shiprocket_order_id: order.shiprocket?.order_id ?? '',
    shipment_id: order.shiprocket?.shipment_id ?? '',
    alert: order.shiprocket?.alert ?? '',
    alert_message: order.shiprocket?.alert_message ?? '',
    ndr_action: order.shiprocket?.ndr_action ?? '',
    ndr_actioned_at: isoOrNull(order.shiprocket?.ndr_actioned_at),
    pickup_token: order.shiprocket?.pickup_token ?? '',
    parcel: {
      weight_kg: parcel.weight_kg,
      length_cm: parcel.length_cm,
      breadth_cm: parcel.breadth_cm,
      height_cm: parcel.height_cm,
      volumetric_weight_kg: parcel.volumetric_weight_kg,
      chargeable_weight_kg: parcel.chargeable_weight_kg,
      source: parcel.source,
      sent_at: isoOrNull(parcel.sent_at),
    },
    parcel_sent: sent,
    packaging_missing: order.line_items
      .filter((l) => !complete(l))
      .map(lineLabel),
    address_problems: addressProblems(shipToOf(order)),
  };
}

export type ShipmentDocument = 'LABEL' | 'INVOICE' | 'MANIFEST';

/** One PDF (label, invoice or manifest) covering every given order; each order keeps its link. */
export async function documentFor(orders: IProductOrder[], kind: ShipmentDocument): Promise<string> {
  return withShiprocketAccount(await accountForOrders(orders), () => documentOnAccount(orders, kind));
}

async function documentOnAccount(orders: IProductOrder[], kind: ShipmentDocument): Promise<string> {
  const booked = orders.filter((o) => o.shiprocket.shipment_id && o.shiprocket.order_id);
  if (booked.length === 0) bad('None of these orders has a ShipRocket shipment yet');
  if (kind !== 'INVOICE' && booked.some((o) => !o.shiprocket.awb)) bad('Assign a courier (AWB) to every selected order first');
  const shipmentIds = booked.map((o) => o.shiprocket.shipment_id);
  const orderIds = booked.map((o) => o.shiprocket.order_id);
  let url: string;
  if (kind === 'LABEL') url = await generateLabel(shipmentIds);
  else if (kind === 'INVOICE') url = await printInvoice(orderIds);
  else url = await manifestFor(shipmentIds, orderIds);
  const field = { LABEL: 'label_url', INVOICE: 'invoice_url', MANIFEST: 'manifest_url' } as const;
  for (const order of booked) {
    order.shiprocket[field[kind]] = url;
    await order.save();
  }
  return url;
}

export interface ShipmentFile {
  filename: string;
  mime: string;
  content_base64: string;
}

const FILE_STEM: Record<ShipmentDocument, string> = { LABEL: 'label', INVOICE: 'invoice', MANIFEST: 'manifest' };

/**
 * The document itself, not just ShipRocket's link to it — so the console can
 * print it in place and save it under a file name that says which order it is.
 */
export async function documentFile(orders: IProductOrder[], kind: ShipmentDocument): Promise<ShipmentFile> {
  const account = await accountForOrders(orders);
  const url = await withShiprocketAccount(account, () => documentOnAccount(orders, kind));
  const subject = orders.length === 1 ? orders[0].order_no : `${orders.length}-orders`;
  return {
    filename: `${FILE_STEM[kind]}-${subject}.pdf`,
    mime: 'application/pdf',
    content_base64: await withShiprocketAccount(account, () => fetchDocumentPdf(url)),
  };
}
