import { Types, type ClientSession } from 'mongoose';
import { UserVerificationModel } from '@modules/access/verification/verification.model';
import { PodModel } from '@modules/pods/pod/pod.model';
import { InventoryProductModel } from '@modules/venues/inventory/inventory.model';
import { EcommBrandModel } from '@modules/venues/ecommBrand/ecommBrand.model';
import { VenueModel } from '@modules/venues/venue/venue.model';
import { VenueSlotModel } from '@modules/venues/venueSlot/venueSlot.model';
import { ProductOrderModel } from '@modules/commerce/productOrder/productOrder.model';
import { PAN_PATTERN } from '@utils/field-formats';
import { toPaise } from '@utils/money';
import type { IFinanceSettings } from './finance.model';
import { isValidGstin, normalizeGstin } from './gstRegistration';
import { gstSetupOf, shopRateFor } from './gstRates';
import type { IPaymentRelease } from './paymentRelease.model';
import type { PanSource } from './taxDeduction.model';
import { gstInsidePaise } from './taxDeduction.math';

/** Who a payout's money belongs to, as the tax rules need to know them. Reads only. */
export interface TaxPayee {
  pan: string;
  pan_source: PanSource;
  gstin: string;
  composition: boolean;
}

type Release = Pick<IPaymentRelease, 'kind' | 'pod_id' | 'venue_id'>;

interface TaxIds {
  pan?: string | null;
  gstin?: string | null;
}

const panOf = (raw: unknown): string => {
  const pan = typeof raw === 'string' ? raw.trim().toUpperCase() : '';
  return PAN_PATTERN.test(pan) ? pan : '';
};

const gstinOf = (raw: unknown): string => {
  const gstin = normalizeGstin(raw);
  return isValidGstin(gstin) ? gstin : '';
};

/** The PAN the user sent for verification, unless it was turned down. */
async function verifiedPan(userId: string): Promise<string> {
  const row = await UserVerificationModel.findOne({
    user_id: new Types.ObjectId(userId),
    type: 'PAN',
    status: { $ne: 'REJECTED' },
  })
    .select('pan_number')
    .lean<{ pan_number?: string | null }>();
  return panOf(row?.pan_number);
}

async function taxIdsOf(release: Release, userId: string): Promise<{ ids: TaxIds; source: PanSource; composition: boolean }> {
  if (release.kind === 'VENUE_BILLING') {
    const venue = await VenueModel.findById(release.venue_id)
      .select('pan gstin tax_profile')
      .lean<TaxIds & { tax_profile?: { registration?: string } | null }>();
    return { ids: venue ?? {}, source: 'VENUE', composition: venue?.tax_profile?.registration === 'COMPOSITION' };
  }
  if (release.kind === 'ECOMM_PAYMENT') {
    const brands = await EcommBrandModel.find({ owner_user_id: new Types.ObjectId(userId) })
      .select('pan gstin')
      .lean<TaxIds[]>();
    const ids = { pan: brands.find((b) => panOf(b.pan))?.pan, gstin: brands.find((b) => gstinOf(b.gstin))?.gstin };
    return { ids, source: 'BRAND', composition: false };
  }
  return { ids: {}, source: '', composition: false };
}

/** The payee's PAN and GSTIN: their own record's, else the PAN inside the GSTIN, else their verified one. */
export async function taxPayeeOf(release: Release, userId: string): Promise<TaxPayee> {
  const { ids, source, composition } = await taxIdsOf(release, userId);
  const gstin = gstinOf(ids.gstin);
  const own = panOf(ids.pan);
  if (own) return { pan: own, pan_source: source, gstin, composition };
  // Characters 3 to 12 of a GSTIN are the holder's PAN.
  if (gstin) return { pan: gstin.slice(2, 12), pan_source: 'GSTIN', gstin, composition };
  const pan = await verifiedPan(userId);
  return { pan, pan_source: pan ? 'VERIFICATION' : '', gstin, composition };
}

/** The venue's GST inside its price, at the rate the booking froze. */
async function venueGstPaise(release: Release, grossPaise: number, session?: ClientSession): Promise<number> {
  const pod = await PodModel.findById(release.pod_id)
    .select('venue_slot_id')
    .setOptions({ includeDeleted: true })
    .session(session ?? null)
    .lean<{ venue_slot_id?: Types.ObjectId | null }>();
  if (!pod?.venue_slot_id) return 0;
  const slot = await VenueSlotModel.findById(pod.venue_slot_id)
    .select('price_snapshot')
    .lean<{ price_snapshot?: { gst_pct?: number } | null }>();
  return gstInsidePaise(grossPaise, Number(slot?.price_snapshot?.gst_pct) || 0);
}

/** A seller's GST inside their sales on this pod, each product at Finance's rate for its HSN code. */
async function goodsGstPaise(
  release: Release,
  userId: string,
  grossPaise: number,
  fs: Pick<IFinanceSettings, 'gst_setup'>
): Promise<number> {
  const orders = await ProductOrderModel.find({ pod_id: release.pod_id }).select('line_items').lean();
  const lines = orders.flatMap((order) => order.line_items ?? []);
  const products = await InventoryProductModel.find({
    _id: { $in: lines.map((line) => line.product_id) },
    listing_submitted_by_id: userId,
  })
    .select('hsn_code')
    .lean<{ _id: unknown; hsn_code?: string }[]>();
  const hsnById = new Map(products.map((p) => [String(p._id), p.hsn_code ?? '']));
  const setup = gstSetupOf(fs);
  let sold = 0;
  let tax = 0;
  for (const line of lines) {
    const hsn = hsnById.get(String(line.product_id));
    if (hsn === undefined) continue;
    const paise = toPaise(line.gross);
    sold += paise;
    tax += gstInsidePaise(paise, shopRateFor(setup, hsn));
  }
  return sold > 0 ? Math.round((grossPaise * tax) / sold) : 0;
}

/**
 * The payee's own GST inside a sale, which neither tax is charged on. A host's
 * share is already net of GST, and a payee with no GSTIN charges none.
 */
export async function payeeGstPaise(
  release: Release,
  payee: TaxPayee,
  userId: string,
  grossPaise: number,
  fs: Pick<IFinanceSettings, 'gst_setup'>,
  session?: ClientSession
): Promise<number> {
  if (!payee.gstin || payee.composition) return 0;
  if (release.kind === 'VENUE_BILLING') return venueGstPaise(release, grossPaise, session);
  if (release.kind === 'ECOMM_PAYMENT') return goodsGstPaise(release, userId, grossPaise, fs);
  return 0;
}
