import { Types } from 'mongoose';
import { idText } from '@modules/commerce/store/store.shared';
import { StoreProductModel } from '@modules/commerce/store/storeProduct.model';
import { PodModel } from '@modules/pods/pod/pod.model';
import { InventoryProductModel } from '@modules/venues/inventory/inventory.model';
import { VenueModel } from '@modules/venues/venue/venue.model';
import { logs } from '@observability/log';
import { gstState } from '@services/pdf/gst';
import { paymentProductLines } from './payment.invoicePhotos';
import type { IPayment } from './payment.model';

/**
 * What a tax invoice states beyond the money (CGST Rules, rule 46): where the
 * supply is made, where the goods went and each product's HSN code. All of it
 * is read off what is already stored; nothing is priced again.
 */

interface Address {
  line1?: string;
  line2?: string;
  landmark?: string;
  city?: string;
  state?: string;
  pincode?: string;
}

const shippingAddress = (doc: Pick<IPayment, 'metadata'>): Address | undefined =>
  (doc.metadata?.shipping_address ?? undefined) as Address | undefined;

const clean = (value?: string) => (value ?? '').trim();

/** The delivery address of a shipped order, when it is not the billing address. */
export function invoiceDeliveryLines(doc: Pick<IPayment, 'metadata' | 'billing'>): string[] {
  const to = shippingAddress(doc);
  if (!to) return [];
  const bill = doc.billing;
  if (clean(to.line1) === clean(bill?.line1) && clean(to.pincode) === clean(bill?.pincode)) return [];
  return [to.line1, to.line2, to.landmark, to.city, to.state, to.pincode].map(clean).filter(Boolean);
}

/** The state of the venue the pod is held at, or '' when there is none we can read. */
async function venueState(podId: string): Promise<string> {
  if (!Types.ObjectId.isValid(podId)) return '';
  const pod = await PodModel.findById(podId).select('venue_id').lean();
  if (!pod?.venue_id) return '';
  const venue = await VenueModel.findById(pod.venue_id).select('state state_code').lean();
  return [venue?.state, venue?.state_code].find((value) => gstState(value)) ?? '';
}

/**
 * The state the supply is made in: where shipped goods are delivered, else
 * where the pod is held (IGST Act s.10(1), s.12(6)), else the buyer's own.
 */
export async function invoicePlaceOfSupply(
  doc: Pick<IPayment, 'metadata' | 'billing' | 'pod_id' | 'payment_id'>
): Promise<string> {
  const delivered = shippingAddress(doc)?.state;
  if (delivered) return delivered;
  const linePod = paymentProductLines(doc).map((line) => idText(line.pod_id)).find(Boolean);
  try {
    const held = await venueState(idText(doc.pod_id) || (linePod ?? ''));
    if (held) return held;
  } catch (error) {
    logs.server.warn('payment', 'invoicePlaceOfSupply', { paymentId: doc.payment_id, error });
  }
  return doc.billing?.state ?? '';
}

/** HSN code by product id: the one frozen on the line at checkout, else the product's own today. */
export async function invoiceHsnCodes(doc: Pick<IPayment, 'metadata' | 'payment_id'>): Promise<Map<string, string>> {
  const lines = paymentProductLines(doc);
  const frozen = new Map(
    lines
      .filter((line) => typeof line.hsn_code === 'string' && line.hsn_code)
      .map((line) => [idText(line.product_id), line.hsn_code as string] as const)
  );
  const ids = [
    ...new Set(
      lines.map((line) => idText(line.product_id)).filter((id) => Types.ObjectId.isValid(id) && !frozen.has(id))
    ),
  ];
  if (ids.length === 0) return frozen;
  try {
    const [stocked, store] = await Promise.all([
      InventoryProductModel.find({ _id: { $in: ids } }).select('hsn_code').lean(),
      StoreProductModel.find({ _id: { $in: ids } }).select('hsn_code').lean(),
    ]);
    const found = [...stocked, ...store].filter((p) => p.hsn_code);
    return new Map([...frozen, ...found.map((p) => [String(p._id), p.hsn_code] as const)]);
  } catch (error) {
    // The invoice still goes out: the code is looked up again on the next download.
    logs.server.warn('payment', 'invoiceHsnCodes', { paymentId: doc.payment_id, error });
    return frozen;
  }
}

/** Money on the bill that was charged no tax: a venue's rental deposits, when it does not tax them. */
export function invoiceNonTaxable(doc: Pick<IPayment, 'metadata'>): number {
  if (doc.metadata?.rental_deposit_gst !== false) return 0;
  return Math.max(0, Number(doc.metadata.rental_deposit_total) || 0);
}
