import { Schema, model, type Document, type Types } from 'mongoose';

export type InventoryStatus = 'ACTIVE' | 'DRAFT' | 'OUT_OF_STOCK' | 'ARCHIVED';

/** The longest return window a brand may offer on a product, in days. */
export const RETURN_WINDOW_MAX_DAYS = 30;
export type InventoryVisibility = 'PUBLIC' | 'INTERNAL';
export type ProductType = 'CONSUMABLE' | 'MERCHANDISE' | 'EQUIPMENT';
export type ProductListingReviewStatus = 'PENDING' | 'APPROVED' | 'DENIED';
export type ProductListingDeliveryTarget = 'HOST' | 'VENUE' | 'SHIPROCKET';
export type ProductOwnership = 'DUNCIT' | 'BRAND';
/** How a unit is packed for the courier. */
export type PackageType = 'BOX' | 'POLYBAG' | 'ENVELOPE' | 'OTHER';
export const PACKAGE_TYPES: PackageType[] = ['BOX', 'POLYBAG', 'ENVELOPE', 'OTHER'];
export type UnitType =
  | 'BOTTLE'
  | 'PIECE'
  | 'PACKET'
  | 'BOX'
  | 'KG'
  | 'LITRE'
  | 'METER'
  | 'OTHER';

/** A purchasable variant of a product (e.g. by colour / size), each with its own
 * price, stock, SKU and images. A product with no variants behaves as before —
 * the flat fields act as its single implicit variant. */
/** One resolved option value on a variant, e.g. { name: 'Size', value: 'M' }. */
export interface IVariantOptionValue {
  name: string;
  value: string;
}

/** A product-level option definition, e.g. { name: 'Size', values: ['S','M','L'] }.
 * Variants are the cartesian product of every option's values. */
export interface IProductOption {
  name: string;
  values: string[];
}

export interface IProductVariant {
  _id?: Types.ObjectId;
  option_label: string;
  option_values: IVariantOptionValue[];
  sku: string;
  color: string;
  size_label: string;
  description: string;
  unit_cost: number;
  /** Compare-at price (MRP) the pet store strikes through. 0 = none. */
  mrp: number;
  inventory_count: number;
  images: string[];
  height_cm: number;
  breadth_cm: number;
  length_cm: number;
  weight_kg: number;
  view_count: number;
  click_count: number;
}

/** One Super → Category → Sub taxonomy row a product is sold in. A product may
 * carry several; it surfaces in a pod when any row matches the pod's category.
 * Mirrors Host.host_categories so the two stay structurally identical. */
export interface IProductCategory {
  super_category_id: Types.ObjectId | null;
  category_id: Types.ObjectId | null;
  sub_category_id: Types.ObjectId | null;
  super_category_name: string;
  category_name: string;
  sub_category_name: string;
}

export interface IInventoryProduct extends Document {
  product_name: string;
  sku: string;
  options: IProductOption[];
  variants: IProductVariant[];
  categories: IProductCategory[];
  barcode: string;
  short_description: string;
  description: string;

  category_id: Types.ObjectId | null;
  // E-commerce brand this product belongs to + the 3-level taxonomy (the same
  // Category collection pods use): super → category (category_id) → sub.
  brand_id: Types.ObjectId | null;
  super_category_id: Types.ObjectId | null;
  sub_category_id: Types.ObjectId | null;
  brand_name: string;
  product_type: ProductType;
  unit_type: UnitType;

  image_url: string;
  images: string[];

  min_order_qty: number;
  max_order_qty: number;
  low_stock_alert: number;
  /** When true, notify the listing owner once available stock drops to/below low_stock_alert. */
  notify_low_stock: boolean;
  /** Days after delivery a buyer may return this product (0 = not returnable). Set by the brand. */
  return_window_days: number;
  /** Where the product was made, and for an imported one who imported it. Blank until stated. */
  country_of_origin?: string;
  importer_details?: string;
  warranty_terms?: string;
  return_shipping?: string;
  inventory_count: number;
  reserved_count: number;
  damaged_count: number;
  requested_count: number;

  vendor_name: string;
  supplier_contact: string;

  unit_cost: number;
  purchase_price: number;
  selling_price: number;
  tax_percent: number;
  discount_percent: number;

  weight_volume: string;
  expiry_date: Date | null;
  manufacturing_date: Date | null;
  batch_number: string;
  storage_instructions: string;

  status: InventoryStatus;
  visibility: InventoryVisibility;
  tags: string[];

  pod_available: boolean;
  host_request_allowed: boolean;
  delivery_available: boolean;
  delivery_charge: number;
  /** Line subtotal (qty × unit price) at/above which this product's delivery is
   * free. null = no free-delivery offer on this product. */
  free_delivery_above: number | null;

  listing_review_status: ProductListingReviewStatus;
  listing_review_notes: string;
  listing_submitted_by_id: string | null;
  listing_submitted_by_name: string;
  listing_reviewed_by_id: string | null;
  is_duncit_delivery_partner: boolean;
  ownership: ProductOwnership;
  /** Buyer engagement counters (forward-only; incremented from the apps). */
  view_count: number;
  click_count: number;
  size_label: string;
  /** The PACKED parcel of one unit (box included) — what ShipRocket rates and
   * bills. A variant's own values win; a variant left at 0 falls back to these. */
  height_cm: number;
  length_cm: number;
  breadth_cm: number;
  weight_kg: number;
  package_type: PackageType;
  /** HSN code on the GST invoice (pet food 2309, toys 9503). */
  hsn_code: string;
  is_fragile: boolean;
  is_liquid: boolean;
  /** Days a sealed unit stays good (food, medicine); null when it doesn't expire. */
  shelf_life_days: number | null;
  /** Compare-at price (MRP) of a product without variants; each variant carries its own. 0 = none. */
  mrp: number;
  color: string;
  commission_pct: number;
  delivery_target: ProductListingDeliveryTarget;
  /** The Duncit warehouse (BrandPickupLocation, owner_kind DUNCIT) this product
   * ships from. Required for Duncit-owned products (enforced in the service);
   * the warehouse pincode is the ShipRocket rate/shipment origin. */
  pickup_location_id: Types.ObjectId | null;

  is_active: boolean;

  last_updated_by_id: string | null;

  created_at: Date;
  updated_at: Date;
}

const variantSchema = new Schema<IProductVariant>(
  {
    option_label: { type: String, default: '', trim: true, maxlength: 120 },
    option_values: {
      type: [
        new Schema<IVariantOptionValue>(
          { name: { type: String, default: '', trim: true, maxlength: 60 }, value: { type: String, default: '', trim: true, maxlength: 120 } },
          { _id: false }
        ),
      ],
      default: [],
    },
    sku: { type: String, default: '', uppercase: true, trim: true, maxlength: 60 },
    color: { type: String, default: '', trim: true, maxlength: 80 },
    size_label: { type: String, default: '', trim: true, maxlength: 120 },
    description: { type: String, default: '', trim: true, maxlength: 4000 },
    unit_cost: { type: Number, default: 0, min: 0, max: 1000000 },
    mrp: { type: Number, default: 0, min: 0, max: 1000000 },
    inventory_count: { type: Number, default: 0, min: 0 },
    images: { type: [String], default: [] },
    height_cm: { type: Number, default: 0, min: 0 },
    breadth_cm: { type: Number, default: 0, min: 0 },
    length_cm: { type: Number, default: 0, min: 0 },
    weight_kg: { type: Number, default: 0, min: 0 },
    view_count: { type: Number, default: 0, min: 0 },
    click_count: { type: Number, default: 0, min: 0 },
  },
  { _id: true }
);

const productOptionSchema = new Schema<IProductOption>(
  {
    name: { type: String, default: '', trim: true, maxlength: 60 },
    values: { type: [String], default: [] },
  },
  { _id: false }
);

const productCategorySchema = new Schema<IProductCategory>(
  {
    super_category_id: { type: Schema.Types.ObjectId, ref: 'Category', default: null },
    category_id: { type: Schema.Types.ObjectId, ref: 'Category', default: null },
    sub_category_id: { type: Schema.Types.ObjectId, ref: 'Category', default: null },
    super_category_name: { type: String, default: '' },
    category_name: { type: String, default: '' },
    sub_category_name: { type: String, default: '' },
  },
  { _id: false }
);

const productSchema = new Schema<IInventoryProduct>(
  {
    product_name: { type: String, required: true, trim: true, maxlength: 200 },
    sku: { type: String, required: true, unique: true, uppercase: true, trim: true, maxlength: 50 },
    options: { type: [productOptionSchema], default: [] },
    variants: { type: [variantSchema], default: [] },
    categories: { type: [productCategorySchema], default: [] },
    barcode: { type: String, default: '', trim: true, maxlength: 80 },
    short_description: { type: String, default: '', trim: true, maxlength: 280 },
    description: { type: String, default: '', trim: true, maxlength: 4000 },

    category_id: { type: Schema.Types.ObjectId, ref: 'Category', default: null },
    brand_id: { type: Schema.Types.ObjectId, ref: 'EcommBrand', default: null, index: true },
    super_category_id: { type: Schema.Types.ObjectId, ref: 'Category', default: null, index: true },
    sub_category_id: { type: Schema.Types.ObjectId, ref: 'Category', default: null, index: true },
    brand_name: { type: String, default: '', trim: true, maxlength: 120 },
    product_type: {
      type: String,
      enum: ['CONSUMABLE', 'MERCHANDISE', 'EQUIPMENT'],
      default: 'CONSUMABLE',
    },
    unit_type: {
      type: String,
      enum: ['BOTTLE', 'PIECE', 'PACKET', 'BOX', 'KG', 'LITRE', 'METER', 'OTHER'],
      default: 'PIECE',
    },

    image_url: { type: String, default: '', trim: true },
    images: { type: [String], default: [] },

    min_order_qty: { type: Number, default: 1, min: 0 },
    max_order_qty: { type: Number, default: 100, min: 0 },
    low_stock_alert: { type: Number, default: 5, min: 0 },
    notify_low_stock: { type: Boolean, default: false },
    return_window_days: { type: Number, default: 0, min: 0, max: RETURN_WINDOW_MAX_DAYS },
    country_of_origin: { type: String, default: '', trim: true, maxlength: 80 },
    importer_details: { type: String, default: '', trim: true, maxlength: 500 },
    warranty_terms: { type: String, default: '', trim: true, maxlength: 200 },
    return_shipping: { type: String, default: '', trim: true, maxlength: 200 },
    inventory_count: { type: Number, required: true, min: 0, default: 0 },
    reserved_count: { type: Number, default: 0, min: 0 },
    damaged_count: { type: Number, default: 0, min: 0 },
    requested_count: { type: Number, required: true, min: 0, default: 0 },

    vendor_name: { type: String, default: '', trim: true, maxlength: 120 },
    supplier_contact: { type: String, default: '', trim: true, maxlength: 120 },

    unit_cost: { type: Number, required: true, min: 0, max: 1000000 },
    purchase_price: { type: Number, default: 0, min: 0 },
    selling_price: { type: Number, default: 0, min: 0 },
    tax_percent: { type: Number, default: 0, min: 0, max: 100 },
    discount_percent: { type: Number, default: 0, min: 0, max: 100 },

    weight_volume: { type: String, default: '', trim: true, maxlength: 60 },
    expiry_date: { type: Date, default: null },
    manufacturing_date: { type: Date, default: null },
    batch_number: { type: String, default: '', trim: true, maxlength: 60 },
    storage_instructions: { type: String, default: '', trim: true, maxlength: 500 },

    status: {
      type: String,
      enum: ['ACTIVE', 'DRAFT', 'OUT_OF_STOCK', 'ARCHIVED'],
      default: 'ACTIVE',
      index: true,
    },
    visibility: {
      type: String,
      enum: ['PUBLIC', 'INTERNAL'],
      default: 'PUBLIC',
    },
    tags: { type: [String], default: [] },

    pod_available: { type: Boolean, default: true },
    host_request_allowed: { type: Boolean, default: true },
    delivery_available: { type: Boolean, default: false },
    delivery_charge: { type: Number, default: 0, min: 0 },
    free_delivery_above: { type: Number, default: null, min: 0 },

    listing_review_status: {
      type: String,
      enum: ['PENDING', 'APPROVED', 'DENIED'],
      default: 'APPROVED',
      index: true,
    },
    listing_review_notes: { type: String, default: '', trim: true, maxlength: 1000 },
    listing_submitted_by_id: { type: String, default: null },
    listing_submitted_by_name: { type: String, default: '' },
    listing_reviewed_by_id: { type: String, default: null },
    is_duncit_delivery_partner: { type: Boolean, default: false },
    // Duncit's own catalogue product vs an external partner brand's listing.
    ownership: { type: String, enum: ['DUNCIT', 'BRAND'], default: 'DUNCIT', index: true },
    view_count: { type: Number, default: 0, min: 0 },
    click_count: { type: Number, default: 0, min: 0 },
    size_label: { type: String, default: '', trim: true, maxlength: 120 },
    height_cm: { type: Number, default: 0, min: 0 },
    length_cm: { type: Number, default: 0, min: 0 },
    breadth_cm: { type: Number, default: 0, min: 0 },
    weight_kg: { type: Number, default: 0, min: 0 },
    package_type: { type: String, enum: PACKAGE_TYPES, default: 'BOX' },
    hsn_code: { type: String, default: '', trim: true, maxlength: 8 },
    is_fragile: { type: Boolean, default: false },
    is_liquid: { type: Boolean, default: false },
    shelf_life_days: { type: Number, default: null, min: 0 },
    mrp: { type: Number, default: 0, min: 0, max: 1000000 },
    color: { type: String, default: '', trim: true, maxlength: 80 },
    commission_pct: { type: Number, default: 5, min: 5, max: 50 },
    delivery_target: { type: String, enum: ['HOST', 'VENUE', 'SHIPROCKET'], default: 'HOST' },
    pickup_location_id: { type: Schema.Types.ObjectId, ref: 'BrandPickupLocation', default: null, index: true },

    is_active: { type: Boolean, default: true },

    last_updated_by_id: { type: String, default: null },
  },
  { timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' } }
);

productSchema.index({ product_name: 1 });
productSchema.index({ status: 1, visibility: 1 });
productSchema.index({ tags: 1 });
// Pod product matching by any of the product's category rows (Super/Category/Sub).
productSchema.index({
  'categories.super_category_id': 1,
  'categories.category_id': 1,
  'categories.sub_category_id': 1,
});

export const InventoryProductModel = model<IInventoryProduct>(
  'InventoryProduct',
  productSchema
);
