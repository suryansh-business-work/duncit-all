import type { PackageType } from '@duncit/utils';

export type ProductType = 'CONSUMABLE' | 'MERCHANDISE' | 'EQUIPMENT';
export type UnitType =
  | 'BOTTLE'
  | 'PIECE'
  | 'PACKET'
  | 'BOX'
  | 'KG'
  | 'LITRE'
  | 'METER'
  | 'OTHER';
export type InventoryStatus = 'ACTIVE' | 'DRAFT' | 'OUT_OF_STOCK' | 'ARCHIVED';
export type ProductOwnership = 'DUNCIT' | 'BRAND';
export type DeliveryTarget = 'HOST' | 'VENUE' | 'SHIPROCKET';
export type InventoryVisibility = 'PUBLIC' | 'INTERNAL';
export type StockMovementType =
  | 'IN'
  | 'OUT'
  | 'RESERVE'
  | 'RELEASE'
  | 'DAMAGE'
  | 'ADJUST';

export interface InventoryProductFormValues {
  id?: string;
  /** Read-only context: who owns the product. Drives the Duncit-only fields;
   * never submitted (it is not part of UpdateInventoryProductInput). */
  ownership: ProductOwnership;
  /** Read-only context: the brand a NEW product is being added to from that
   * brand's catalogue, '' otherwise. Submitted as the create input's brand_id. */
  new_brand_id: string;

  product_name: string;
  sku: string;
  barcode: string;
  short_description: string;
  description: string;

  category_id: string;
  brand_name: string;
  country_of_origin: string;
  importer_details: string;
  warranty_terms: string;
  return_shipping: string;
  product_type: ProductType;
  unit_type: UnitType;

  image_url: string;
  images: string[];

  min_order_qty: number;
  max_order_qty: number;
  low_stock_alert: number;
  inventory_count: number;
  reserved_count: number;
  damaged_count: number;

  vendor_name: string;
  supplier_contact: string;

  unit_cost: number;
  purchase_price: number;
  selling_price: number;
  tax_percent: number;
  discount_percent: number;

  weight_volume: string;
  expiry_date: string;
  manufacturing_date: string;
  batch_number: string;
  storage_instructions: string;

  status: InventoryStatus;
  visibility: InventoryVisibility;
  tags: string[];

  pod_available: boolean;
  host_request_allowed: boolean;
  delivery_available: boolean;
  delivery_charge: number;
  /** How the parcel reaches the buyer. SHIPROCKET is what makes the checkout
   * rate it live from the warehouse below; HOST/VENUE are hand-carried. */
  delivery_target: DeliveryTarget;
  pickup_location_id: string;

  /** The PACKED parcel of one unit, box included — what ShipRocket rates and bills. */
  height_cm: number;
  length_cm: number;
  breadth_cm: number;
  weight_kg: number;
  package_type: PackageType;
  /** GST HSN code, 4-8 digits; required once the product ships through ShipRocket. */
  hsn_code: string;
  is_fragile: boolean;
  is_liquid: boolean;
  /** Days a sealed unit stays good; null when it doesn't expire. */
  shelf_life_days: number | null;
  /** Printed MRP the store strikes the price through from; 0 = none. */
  mrp: number;
}

export const blankProductForm: InventoryProductFormValues = {
  ownership: 'DUNCIT',
  new_brand_id: '',
  product_name: '',
  sku: '',
  barcode: '',
  short_description: '',
  description: '',
  category_id: '',
  brand_name: '',
  country_of_origin: '',
  importer_details: '',
  warranty_terms: '',
  return_shipping: '',
  product_type: 'CONSUMABLE',
  unit_type: 'PIECE',
  image_url: '',
  images: [],
  min_order_qty: 1,
  max_order_qty: 100,
  low_stock_alert: 5,
  inventory_count: 0,
  reserved_count: 0,
  damaged_count: 0,
  vendor_name: '',
  supplier_contact: '',
  unit_cost: 0,
  purchase_price: 0,
  selling_price: 0,
  tax_percent: 0,
  discount_percent: 0,
  weight_volume: '',
  expiry_date: '',
  manufacturing_date: '',
  batch_number: '',
  storage_instructions: '',
  status: 'ACTIVE',
  visibility: 'PUBLIC',
  tags: [],
  pod_available: true,
  host_request_allowed: true,
  delivery_available: false,
  delivery_charge: 0,
  delivery_target: 'HOST',
  pickup_location_id: '',
  height_cm: 0,
  length_cm: 0,
  breadth_cm: 0,
  weight_kg: 0,
  package_type: 'BOX',
  hsn_code: '',
  is_fragile: false,
  is_liquid: false,
  shelf_life_days: null,
  mrp: 0,
};

/** Whether this form picks the product's warehouse and delivery method: every
 * Duncit product, and a new product being added to a brand's catalogue. */
export const managesWarehouse = (values: Pick<InventoryProductFormValues, 'ownership' | 'new_brand_id'>) =>
  values.ownership === 'DUNCIT' || values.new_brand_id !== '';

export function toFormValues(product: any): InventoryProductFormValues {
  if (!product) return blankProductForm;
  const dateOnly = (iso: string | null | undefined) =>
    iso ? new Date(iso).toISOString().slice(0, 10) : '';
  return {
    id: product.id,
    ownership: (product.ownership as ProductOwnership) ?? 'DUNCIT',
    new_brand_id: '',
    product_name: product.product_name ?? '',
    sku: product.sku ?? '',
    barcode: product.barcode ?? '',
    short_description: product.short_description ?? '',
    description: product.description ?? '',
    category_id: product.category_id ?? '',
    brand_name: product.brand_name ?? '',
    country_of_origin: product.country_of_origin ?? '',
    importer_details: product.importer_details ?? '',
    warranty_terms: product.warranty_terms ?? '',
    return_shipping: product.return_shipping ?? '',
    product_type: (product.product_type as ProductType) ?? 'CONSUMABLE',
    unit_type: (product.unit_type as UnitType) ?? 'PIECE',
    image_url: product.image_url ?? '',
    images: Array.isArray(product.images) ? product.images : [],
    min_order_qty: product.min_order_qty ?? 1,
    max_order_qty: product.max_order_qty ?? 100,
    low_stock_alert: product.low_stock_alert ?? 5,
    inventory_count: product.inventory_count ?? 0,
    reserved_count: product.reserved_count ?? 0,
    damaged_count: product.damaged_count ?? 0,
    vendor_name: product.vendor_name ?? '',
    supplier_contact: product.supplier_contact ?? '',
    unit_cost: product.unit_cost ?? 0,
    purchase_price: product.purchase_price ?? 0,
    selling_price: product.selling_price ?? 0,
    tax_percent: product.tax_percent ?? 0,
    discount_percent: product.discount_percent ?? 0,
    weight_volume: product.weight_volume ?? '',
    expiry_date: dateOnly(product.expiry_date),
    manufacturing_date: dateOnly(product.manufacturing_date),
    batch_number: product.batch_number ?? '',
    storage_instructions: product.storage_instructions ?? '',
    status: (product.status as InventoryStatus) ?? 'ACTIVE',
    visibility: (product.visibility as InventoryVisibility) ?? 'PUBLIC',
    tags: Array.isArray(product.tags) ? product.tags : [],
    pod_available: product.pod_available ?? true,
    host_request_allowed: product.host_request_allowed ?? true,
    delivery_available: product.delivery_available ?? false,
    delivery_charge: product.delivery_charge ?? 0,
    delivery_target: (product.delivery_target as DeliveryTarget) ?? 'HOST',
    pickup_location_id: product.pickup_location_id ?? '',
    height_cm: product.height_cm ?? 0,
    length_cm: product.length_cm ?? 0,
    breadth_cm: product.breadth_cm ?? 0,
    weight_kg: product.weight_kg ?? 0,
    package_type: (product.package_type as PackageType) ?? 'BOX',
    hsn_code: product.hsn_code ?? '',
    is_fragile: product.is_fragile ?? false,
    is_liquid: product.is_liquid ?? false,
    shelf_life_days: product.shelf_life_days ?? null,
    mrp: product.mrp ?? 0,
  };
}

export function toSubmitInput(values: InventoryProductFormValues) {
  // `ownership` is read-only context, not a field of UpdateInventoryProductInput.
  const { id: _id, ownership, new_brand_id, pickup_location_id, delivery_target, ...rest } = values;
  const input = {
    ...rest,
    sku: rest.sku.trim().toUpperCase(),
    category_id: rest.category_id || null,
    expiry_date: rest.expiry_date || null,
    manufacturing_date: rest.manufacturing_date || null,
    images: rest.images.filter(Boolean),
  };
  // Adding to a brand's catalogue: the warehouse is one of that brand's own.
  if (new_brand_id) return { ...input, delivery_target, pickup_location_id, brand_id: new_brand_id };
  // An existing brand product keeps the warehouse it was listed with, which
  // this form does not manage — so it must not write that field, or the
  // delivery method that depends on it, back either.
  if (ownership === 'BRAND') return input;
  return { ...input, delivery_target, pickup_location_id };
}
