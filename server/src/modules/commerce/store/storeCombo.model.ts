import { Schema, model, type Types } from 'mongoose';

/** PERCENT takes a share off the set; FIXED_PRICE sells the whole set at one price. */
export type StoreComboOfferType = 'PERCENT' | 'FIXED_PRICE';
export const STORE_COMBO_OFFER_TYPES: StoreComboOfferType[] = ['PERCENT', 'FIXED_PRICE'];

export interface IStoreComboItem {
  product_id: Types.ObjectId;
  /** The size or colour in the set; '' for a product that has none. */
  variant_id: string;
  qty: number;
}

/**
 * Products sold together for less, set up in the Ecomm portal. It holds only
 * WHAT is in the set and the offer on it: prices and stock are the products'
 * own, read each time. The saving comes off any cart that carries the full set,
 * however its products got there (`store.combos.pricing`).
 */
export interface IStoreCombo {
  _id: Types.ObjectId;
  name: string;
  slug: string;
  description: string;
  /** A picture of the set; blank shows the products' own photos. */
  image_url: string;
  offer_type: StoreComboOfferType;
  /** Percent off (PERCENT) or the set's price in rupees (FIXED_PRICE). */
  offer_value: number;
  /** Whether a coupon may also come off the products already sold at the combo price. */
  allow_coupon: boolean;
  items: IStoreComboItem[];
  starts_at: Date | null;
  ends_at: Date | null;
  is_active: boolean;
  sort_order: number;
  created_at: Date;
  updated_at: Date;
}

const comboItemSchema = new Schema<IStoreComboItem>(
  {
    product_id: { type: Schema.Types.ObjectId, ref: 'StoreProduct', required: true },
    variant_id: { type: String, default: '' },
    qty: { type: Number, default: 1, min: 1, max: 10 },
  },
  { _id: false }
);

const comboSchema = new Schema<IStoreCombo>(
  {
    name: { type: String, required: true, trim: true, maxlength: 100 },
    slug: { type: String, required: true, unique: true, trim: true, lowercase: true, maxlength: 120 },
    description: { type: String, default: '', trim: true, maxlength: 400 },
    image_url: { type: String, default: '', trim: true, maxlength: 1000 },
    offer_type: { type: String, enum: STORE_COMBO_OFFER_TYPES, default: 'PERCENT' },
    offer_value: { type: Number, required: true, min: 1 },
    allow_coupon: { type: Boolean, default: false },
    items: { type: [comboItemSchema], default: [] },
    starts_at: { type: Date, default: null },
    ends_at: { type: Date, default: null },
    is_active: { type: Boolean, default: true },
    sort_order: { type: Number, default: 0 },
  },
  { timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' }, collection: 'store_combos' }
);

// The combos page reads the live ones in order; a cart, the ones holding its products.
comboSchema.index({ is_active: 1, sort_order: 1 });
comboSchema.index({ 'items.product_id': 1 });

export const StoreComboModel = model<IStoreCombo>('StoreCombo', comboSchema);

/** Live: switched on, and today sits inside its dates. */
export const liveCombo = (now = new Date()) => ({
  is_active: true,
  $and: [
    { $or: [{ starts_at: null }, { starts_at: { $lte: now } }] },
    { $or: [{ ends_at: null }, { ends_at: { $gte: now } }] },
  ],
});

/** The live combos a cart holding these products could earn. */
export const combosForProducts = (productIds: string[]): Promise<IStoreCombo[]> =>
  StoreComboModel.find({ ...liveCombo(), 'items.product_id': { $in: productIds } })
    .sort({ sort_order: 1, _id: 1 })
    .lean<IStoreCombo[]>()
    .exec();
