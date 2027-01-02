import { randomInt } from 'node:crypto';
import { GraphQLError } from 'graphql';
import { displayFrom, userDisplayMap } from '@modules/access/user/user.display';
import { logs } from '@observability/log';
import { Types } from 'mongoose';
import type { AuthUser } from '@context';
import { PodModel } from '@modules/pods/pod/pod.model';
import { ClubModel } from '@modules/clubs/club/club.model';
import { ProductOrderModel } from '@modules/commerce/productOrder/productOrder.model';
import { effectiveRoleKeys } from '@modules/access/user/effective-roles';
import { EcommBrandModel, ownedBrandIds } from '@modules/venues/ecommBrand/ecommBrand.model';
import { brandPolicyOf } from '@modules/commerce/podShopPolicy/podShopPolicy.lookup';
import { freeDeliveryFrom } from '@modules/commerce/podShopPolicy/podShopPolicy.rules';
import { BrandPickupLocationModel } from '@modules/venues/brandPickupLocation/brandPickupLocation.model';
import { BRAND_PINCODE } from '@modules/venues/ecommBrand/brandDeliveryPincode.model';
import { brandDeliveryPincodeService } from '@modules/venues/ecommBrand/brandDeliveryPincode.service';
import { runTableQuery, type TableEntityConfig, type TableQueryInput } from '@utils/table-query';
import { moderationService } from '@modules/moderation/moderation.service';
import { notificationService } from '@modules/engagement/notification/notification.service';
import { UserModel } from '@modules/access/user/user.model';
import { notifyLater } from '@services/notify/notify.service';
import { transitionEntityId } from '@modules/platform/whatsapp/whatsapp.entity';
import { idText } from '@modules/commerce/store/store.shared';
import { sendEmail } from '@services/email/email.service';
import {
  InventoryProductModel,
  RETURN_WINDOW_MAX_DAYS,
  type IInventoryProduct,
  type IProductVariant,
} from './inventory.model';
import {
  assertMrp,
  packagingMissing,
  parcelOf,
  validatePackagingInput,
} from './inventory.packaging';
import { InventoryActivityLogModel } from './inventoryActivityLog.model';
import { InventoryStockMovementModel } from './inventoryStockMovement.model';
import { ADMIN_RW } from './inventory.roles';
import { POD_VISIBLE_FILTER } from '@utils/hidden';
import { roundAmount as round2 } from '@utils/money';

const ECOMM_MANAGER_ROLE = 'ECOMM_MANAGER';
const SKU_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

const randomSku = () => {
  let s = '';
  for (let i = 0; i < 8; i++) {
    s += SKU_ALPHABET[randomInt(SKU_ALPHABET.length)];
  }
  return s;
};

const TRACKED_FIELDS = [
  'product_name',
  'sku',
  'short_description',
  'description',
  'category_id',
  'brand_name',
  'product_type',
  'unit_type',
  'image_url',
  'images',
  'min_order_qty',
  'max_order_qty',
  'low_stock_alert',
  'inventory_count',
  'reserved_count',
  'damaged_count',
  'vendor_name',
  'supplier_contact',
  'unit_cost',
  'purchase_price',
  'selling_price',
  'tax_percent',
  'discount_percent',
  'weight_volume',
  'expiry_date',
  'manufacturing_date',
  'batch_number',
  'storage_instructions',
  'status',
  'visibility',
  'tags',
  'pod_available',
  'host_request_allowed',
  'delivery_available',
  'delivery_charge',
  'free_delivery_above',
  'country_of_origin',
  'importer_details',
  'warranty_terms',
  'return_shipping',
  'listing_review_status',
  'listing_review_notes',
  'listing_submitted_by_id',
  'listing_submitted_by_name',
  'listing_reviewed_by_id',
  'listing_reviewed_by_name',
  'is_duncit_delivery_partner',
  'size_label',
  'height_cm',
  'length_cm',
  'breadth_cm',
  'weight_kg',
  'package_type',
  'hsn_code',
  'is_fragile',
  'is_liquid',
  'shelf_life_days',
  'mrp',
  'color',
  'commission_pct',
  'delivery_target',
  'pickup_location_id',
  'barcode',
  'is_active',
] as const;

const STOCK_FIELDS = new Set([
  'inventory_count',
  'reserved_count',
  'damaged_count',
]);

const dateToIso = (d: Date | null | undefined) => (d ? d.toISOString() : null);

/** The two read-only weights a courier bills by, for the product/variant payload. */
const weightsOf = (parcel: { volumetric_weight_kg: number; chargeable_weight_kg: number }) => ({
  volumetric_weight_kg: parcel.volumetric_weight_kg,
  chargeable_weight_kg: parcel.chargeable_weight_kg,
});

export const inventoryProductToPub = (product: IInventoryProduct) => {
  const inventory = Number(product.inventory_count) || 0;
  const requested = Number(product.requested_count) || 0;
  const reserved = Number(product.reserved_count) || 0;
  return {
    id: String(product._id),
    product_name: product.product_name ?? '',
    sku: product.sku ?? '',
    options: Array.isArray(product.options)
      ? product.options.map((o) => ({ name: o.name ?? '', values: Array.isArray(o.values) ? o.values : [] }))
      : [],
    variants: Array.isArray(product.variants)
      ? product.variants.map((v) => ({
          id: String(v._id),
          option_label: v.option_label ?? '',
          option_values: Array.isArray(v.option_values)
            ? v.option_values.map((o) => ({ name: o.name ?? '', value: o.value ?? '' }))
            : [],
          sku: v.sku ?? '',
          color: v.color ?? '',
          size_label: v.size_label ?? '',
          description: v.description ?? '',
          unit_cost: v.unit_cost ?? 0,
          inventory_count: v.inventory_count ?? 0,
          images: Array.isArray(v.images) ? v.images : [],
          height_cm: v.height_cm ?? 0,
          breadth_cm: v.breadth_cm ?? 0,
          length_cm: v.length_cm ?? 0,
          weight_kg: v.weight_kg ?? 0,
          mrp: v.mrp ?? 0,
          ...weightsOf(parcelOf(product, v)),
        }))
      : [],
    categories: Array.isArray(product.categories)
      ? product.categories.map((c) => ({
          super_category_id: c.super_category_id ? String(c.super_category_id) : null,
          category_id: c.category_id ? String(c.category_id) : null,
          sub_category_id: c.sub_category_id ? String(c.sub_category_id) : null,
          super_category_name: c.super_category_name ?? '',
          category_name: c.category_name ?? '',
          sub_category_name: c.sub_category_name ?? '',
        }))
      : [],
    barcode: product.barcode ?? '',
    short_description: product.short_description ?? '',
    description: product.description ?? '',
    category_id: product.category_id ? String(product.category_id) : null,
    brand_id: product.brand_id ? String(product.brand_id) : null,
    super_category_id: product.super_category_id ? String(product.super_category_id) : null,
    sub_category_id: product.sub_category_id ? String(product.sub_category_id) : null,
    brand_name: product.brand_name ?? '',
    product_type: product.product_type ?? 'CONSUMABLE',
    unit_type: product.unit_type ?? 'PIECE',
    image_url: product.image_url ?? '',
    images: Array.isArray(product.images) ? product.images : [],
    min_order_qty: product.min_order_qty ?? 1,
    max_order_qty: product.max_order_qty ?? 100,
    low_stock_alert: product.low_stock_alert ?? 5,
    notify_low_stock: !!product.notify_low_stock,
    return_window_days: product.return_window_days ?? 0,
    country_of_origin: product.country_of_origin ?? '',
    importer_details: product.importer_details ?? '',
    warranty_terms: product.warranty_terms ?? '',
    return_shipping: product.return_shipping ?? '',
    inventory_count: inventory,
    reserved_count: reserved,
    damaged_count: product.damaged_count ?? 0,
    requested_count: requested,
    available_count: Math.max(inventory - requested - reserved, 0),
    // Real pod availability is attached by listAvailablePodProducts; defaults to 0
    // everywhere else so the non-null schema field always resolves.
    pod_available_count: 0,
    vendor_name: product.vendor_name ?? '',
    supplier_contact: product.supplier_contact ?? '',
    unit_cost: product.unit_cost ?? 0,
    purchase_price: product.purchase_price ?? 0,
    selling_price: product.selling_price ?? 0,
    tax_percent: product.tax_percent ?? 0,
    discount_percent: product.discount_percent ?? 0,
    weight_volume: product.weight_volume ?? '',
    expiry_date: dateToIso(product.expiry_date),
    manufacturing_date: dateToIso(product.manufacturing_date),
    batch_number: product.batch_number ?? '',
    storage_instructions: product.storage_instructions ?? '',
    status: product.status ?? 'ACTIVE',
    visibility: product.visibility ?? 'PUBLIC',
    tags: Array.isArray(product.tags) ? product.tags : [],
    pod_available: !!product.pod_available,
    host_request_allowed: !!product.host_request_allowed,
    delivery_available: !!product.delivery_available,
    delivery_charge: product.delivery_charge ?? 0,
    free_delivery_above: product.free_delivery_above ?? null,
    listing_review_status: product.listing_review_status ?? 'APPROVED',
    listing_review_notes: product.listing_review_notes ?? '',
    listing_submitted_by_id: product.listing_submitted_by_id ?? null,
    listing_submitted_by_name: product.listing_submitted_by_name ?? '',
    listing_reviewed_by_id: product.listing_reviewed_by_id ?? null,
    is_duncit_delivery_partner: !!product.is_duncit_delivery_partner,
    ownership: product.ownership ?? 'DUNCIT',
    size_label: product.size_label ?? '',
    height_cm: product.height_cm ?? 0,
    length_cm: product.length_cm ?? 0,
    breadth_cm: product.breadth_cm ?? 0,
    weight_kg: product.weight_kg ?? 0,
    package_type: product.package_type ?? 'BOX',
    hsn_code: product.hsn_code ?? '',
    is_fragile: !!product.is_fragile,
    is_liquid: !!product.is_liquid,
    shelf_life_days: product.shelf_life_days ?? null,
    mrp: product.mrp ?? 0,
    ...weightsOf(parcelOf(product)),
    packaging_missing: packagingMissing(product),
    color: product.color ?? '',
    commission_pct: product.commission_pct ?? 5,
    delivery_target: product.delivery_target ?? 'HOST',
    pickup_location_id: product.pickup_location_id ? String(product.pickup_location_id) : null,
    is_active: !!product.is_active,
    last_updated_by_id: product.last_updated_by_id ?? null,
    created_at: product.created_at?.toISOString?.() ?? '',
    updated_at: product.updated_at?.toISOString?.() ?? '',
  };
};

async function generateUniqueSku(): Promise<string> {
  for (let attempt = 0; attempt < 10; attempt++) {
    const candidate = randomSku();
    const exists = await InventoryProductModel.exists({ sku: candidate });
    if (!exists) return candidate;
  }
  throw new GraphQLError('Could not generate a unique SKU, please retry', {
    extensions: { code: 'SKU_GEN_FAILED' },
  });
}

function changedFields(before: any, after: any): string[] {
  const changes: string[] = [];
  for (const field of TRACKED_FIELDS) {
    const a = JSON.stringify(before?.[field] ?? null);
    const b = JSON.stringify(after?.[field] ?? null);
    if (a !== b) changes.push(field);
  }
  return changes;
}

const userInfo = (user: AuthUser | null) => ({
  id: user?.id ?? null,
  name: user?.email || user?.id || 'system',
});

async function logActivity(
  productId: any,
  user: AuthUser | null,
  action: 'CREATE' | 'UPDATE' | 'ARCHIVE' | 'RESTORE' | 'DUPLICATE' | 'DELETE',
  changed_fields: string[],
  notes = ''
) {
  const info = userInfo(user);
  await InventoryActivityLogModel.create({
    product_id: productId,
    user_id: info.id,
    action,
    changed_fields,
    notes,
  });
}

async function recordStockChanges(
  product: IInventoryProduct,
  beforeStock: { inventory_count: number; reserved_count: number; damaged_count: number },
  user: AuthUser | null
) {
  const info = userInfo(user);
  const map: Array<[
    'inventory_count' | 'reserved_count' | 'damaged_count',
    'ADJUST' | 'RESERVE' | 'DAMAGE',
  ]> = [
    ['inventory_count', 'ADJUST'],
    ['reserved_count', 'RESERVE'],
    ['damaged_count', 'DAMAGE'],
  ];
  for (const [field, type] of map) {
    const before = beforeStock[field] ?? 0;
    const after = (product as any)[field] ?? 0;
    if (before === after) continue;
    await InventoryStockMovementModel.create({
      product_id: product._id,
      user_id: info.id,
      type,
      quantity: after - before,
      reason: 'Direct edit',
      balance_after: product.inventory_count,
    });
  }
}

function validateInput(input: any) {
  validatePackagingInput(input);
  if (input.unit_cost !== undefined && input.unit_cost < 0) {
    throw new GraphQLError('Product cost cannot be negative', { extensions: { code: 'BAD_USER_INPUT' } });
  }
  if (input.inventory_count !== undefined && input.inventory_count < 0) {
    throw new GraphQLError('Inventory count cannot be negative', { extensions: { code: 'BAD_USER_INPUT' } });
  }
  if (input.min_order_qty !== undefined && input.max_order_qty !== undefined &&
      input.min_order_qty > input.max_order_qty) {
    throw new GraphQLError('Min order qty cannot exceed max order qty', { extensions: { code: 'BAD_USER_INPUT' } });
  }
}

function cleanText(value: unknown, max = 4000) {
  const raw = value as string | number | boolean | null | undefined;
  return String(raw ?? '').trim().slice(0, max);
}

/** What a buyer is told about a product, as its seller states it, with each field's length. */
const BUYER_FACT_LIMITS = [
  ['country_of_origin', 80],
  ['importer_details', 500],
  ['warranty_terms', 200],
  ['return_shipping', 200],
] as const;

type BuyerFactsInput = Partial<Record<(typeof BUYER_FACT_LIMITS)[number][0], string | null>>;

function listingImages(input: any) {
  const rawImages = Array.isArray(input.images) ? input.images : [];
  return Array.from(new Set([input.image_url, ...rawImages]
    .map((value) => cleanText(value))
    .filter((value) => /^https?:\/\//i.test(value))));
}

/** Shape the listing input into the moderation service's product input:
 * product name + every variant's labels/description + the union of all images. */
function productModerationInput(input: any) {
  const variants = Array.isArray(input.variants) ? input.variants : [];
  const image_urls = Array.from(
    new Set([
      ...listingImages(input),
      ...variants.flatMap((v: any) => (Array.isArray(v.images) ? v.images : [])),
    ])
  );
  return {
    product_name: cleanText(input.product_name, 200),
    variants: variants.map((v: any) => ({
      option_label: v.option_label ?? '',
      size_label: v.size_label ?? '',
      description: v.description ?? '',
    })),
    image_urls,
  };
}

function validateProductListingInput(input: any) {
  if (!cleanText(input.product_name, 200)) {
    throw new GraphQLError('Product title is required', { extensions: { code: 'BAD_USER_INPUT' } });
  }
  if (!input.brand_id || !Types.ObjectId.isValid(input.brand_id)) {
    throw new GraphQLError('Select the brand this product belongs to', { extensions: { code: 'BAD_USER_INPUT' } });
  }
  if (!input.super_category_id || !input.category_id || !input.sub_category_id) {
    throw new GraphQLError('Select a Super category, Category and Sub category', { extensions: { code: 'BAD_USER_INPUT' } });
  }
  if (listingImages(input).length === 0) {
    throw new GraphQLError('Upload at least one product image before submitting', { extensions: { code: 'BAD_USER_INPUT' } });
  }
  if (cleanText(input.description).length < 20) {
    throw new GraphQLError('Product description must be at least 20 characters', { extensions: { code: 'BAD_USER_INPUT' } });
  }
  if (Number(input.inventory_count) < 1) {
    throw new GraphQLError('Inventory availability must be at least 1', { extensions: { code: 'BAD_USER_INPUT' } });
  }
  if (Number(input.unit_cost) <= 0) {
    throw new GraphQLError('Product price must be greater than 0', { extensions: { code: 'BAD_USER_INPUT' } });
  }
  const commission = Number(input.commission_pct);
  if (commission < 5 || commission > 50) {
    throw new GraphQLError('Commission must be between 5% and 50%', { extensions: { code: 'BAD_USER_INPUT' } });
  }
  if (input.free_delivery_above !== undefined && input.free_delivery_above !== null) {
    const threshold = Number(input.free_delivery_above);
    if (!Number.isFinite(threshold) || threshold < 0) {
      throw new GraphQLError('Free-delivery threshold cannot be negative', { extensions: { code: 'BAD_USER_INPUT' } });
    }
  }
  validatePackagingInput(input);
  assertMrp(Number(input.unit_cost), input.mrp);
  validateVariantsInput(input);
}

/** Any shape a Mongo id reaches these helpers in (raw input string or a hydrated doc field). */
type IdLike = Types.ObjectId | string | null | undefined;

/** Nullable ₹ amount: null/undefined/'' → null (offer disabled). */
const toNullableAmount = (value: unknown) => {
  if (value === null || value === undefined || value === '') return null;
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
};

/** A partner listing may only ship from a warehouse of its OWN brand
 * (owner_kind BRAND + matching brand_id) — foreign warehouses are rejected. */
async function assertBrandWarehouse(pickupLocationId: IdLike, brandId: IdLike) {
  if (pickupLocationId === null || pickupLocationId === undefined || pickupLocationId === '') return;
  const id = String(pickupLocationId);
  if (!Types.ObjectId.isValid(id)) {
    throw new GraphQLError('Select a valid pickup address', { extensions: { code: 'BAD_USER_INPUT' } });
  }
  const warehouse = await BrandPickupLocationModel.findById(id).select('owner_kind brand_id review_status is_active');
  const sameBrand = warehouse?.owner_kind === 'BRAND' && String(warehouse.brand_id ?? '') === String(brandId ?? '');
  if (!sameBrand) {
    throw new GraphQLError('Select a pickup address that belongs to this brand', { extensions: { code: 'BAD_USER_INPUT' } });
  }
  // A partner warehouse must be approved before products can ship from it.
  if (warehouse!.review_status !== 'APPROVED') {
    throw new GraphQLError('This pickup address is awaiting approval — it can be used once approved', {
      extensions: { code: 'BAD_USER_INPUT' },
    });
  }
  if (warehouse!.is_active === false) {
    throw new GraphQLError('This pickup address is disabled — enable it under Pickup Addresses, or choose another one', {
      extensions: { code: 'BAD_USER_INPUT' },
    });
  }
}

/** Server-side mirror of the portal's per-variant rules: every variant needs a
 * positive price and non-negative stock, and no two variants may share the same
 * option combination (a duplicate would be unreachable at purchase time). */
function validateVariantsInput(input: any) {
  const variants = Array.isArray(input.variants) ? input.variants : [];
  const seen = new Set<string>();
  for (const v of variants) {
    const label = cleanText(v?.option_label, 120) || 'variant';
    if (Number(v?.unit_cost) <= 0) {
      throw new GraphQLError(`Price for ${label} must be greater than 0`, { extensions: { code: 'BAD_USER_INPUT' } });
    }
    if (Number(v?.inventory_count) < 0) {
      throw new GraphQLError(`Stock for ${label} cannot be negative`, { extensions: { code: 'BAD_USER_INPUT' } });
    }
    validatePackagingInput(v ?? {}, label);
    assertMrp(Number(v?.unit_cost), v?.mrp, label);
    const key = variantComboKey(v);
    if (key && seen.has(key)) {
      throw new GraphQLError(`Duplicate variant combination: ${label}`, { extensions: { code: 'BAD_USER_INPUT' } });
    }
    if (key) seen.add(key);
  }
}

/** A deactivated brand cannot list new products (it is hidden everywhere). */
async function assertBrandActive(brandId: unknown) {
  const raw = brandId as string;
  if (!raw || !Types.ObjectId.isValid(String(raw))) return;
  const brand = await EcommBrandModel.findById(String(raw)).select('is_active status');
  if (brand?.is_active === false) {
    throw new GraphQLError('This brand is deactivated and cannot list new products', {
      extensions: { code: 'BAD_REQUEST' },
    });
  }
  if (brand && brand.status !== 'APPROVED') {
    throw new GraphQLError('This brand is not approved yet — products can be listed once it is', {
      extensions: { code: 'BAD_REQUEST' },
    });
  }
}

/** The brand a Products admin is adding a product to, or null for a Duncit
 * product. The brand must exist and be able to list (approved, active). */
async function adminCreateBrand(brandId: unknown) {
  if (brandId === null || brandId === undefined || brandId === '') return null;
  const id = idText(brandId);
  const brand = Types.ObjectId.isValid(id)
    ? await EcommBrandModel.findById(id).select('brand_name owner_user_id').lean()
    : null;
  if (!brand) throw new GraphQLError('Brand not found', { extensions: { code: 'NOT_FOUND' } });
  await assertBrandActive(id);
  return brand;
}

async function ownedListing(id: string, user: AuthUser | null) {
  if (!user) throw new GraphQLError('Authentication required', { extensions: { code: 'UNAUTHENTICATED' } });
  const doc = await InventoryProductModel.findOne({ _id: id, listing_submitted_by_id: user.id });
  if (!doc) throw new GraphQLError('Product listing not found', { extensions: { code: 'NOT_FOUND' } });
  return doc;
}

async function requireEcommManager(user: AuthUser | null) {
  if (!user) throw new GraphQLError('Authentication required', { extensions: { code: 'UNAUTHENTICATED' } });
  // Resolved the same way `me { roles }` is — reading the role_keys cache here
  // let this gate refuse a partner whose console had just rendered every
  // control as enabled.
  const roles = await effectiveRoleKeys(user.id);
  if (!roles.includes(ECOMM_MANAGER_ROLE)) {
    throw new GraphQLError('You must be an Ecomm Manager to manage product listings', { extensions: { code: 'FORBIDDEN' } });
  }
  return user;
}

/** A partner lists only under a brand it owns; catalogue staff may list under any brand. */
async function assertListingBrandOwned(user: AuthUser, brandId: unknown) {
  const owned = await ownedBrandIds(user.id);
  if (owned.some((id) => String(id) === String(brandId))) return;
  const roles = await effectiveRoleKeys(user.id);
  if (roles.some((role) => ADMIN_RW.includes(role))) return;
  throw new GraphQLError('Not your brand', { extensions: { code: 'FORBIDDEN' } });
}

const toOid = (v: any) => (v && Types.ObjectId.isValid(v) ? new Types.ObjectId(v) : null);

/** Normalize the listing input's category rows to full, valid Super/Category/Sub
 * triples. Falls back to the flat single-triple for single-select/legacy clients
 * so `categories` is always populated with at least the primary row. */
function toCategoryRows(input: any) {
  const rawRows = Array.isArray(input.categories) ? input.categories : [];
  const isFullTriple = (c: any) =>
    c &&
    Types.ObjectId.isValid(c.super_category_id) &&
    Types.ObjectId.isValid(c.category_id) &&
    Types.ObjectId.isValid(c.sub_category_id);
  const rows = rawRows.filter(isFullTriple).map((c: any) => ({
    super_category_id: toOid(c.super_category_id),
    category_id: toOid(c.category_id),
    sub_category_id: toOid(c.sub_category_id),
    super_category_name: cleanText(c.super_category_name, 120),
    category_name: cleanText(c.category_name, 120),
    sub_category_name: cleanText(c.sub_category_name, 120),
  }));
  if (rows.length > 0) return rows;
  if (isFullTriple(input)) {
    return [
      {
        super_category_id: toOid(input.super_category_id),
        category_id: toOid(input.category_id),
        sub_category_id: toOid(input.sub_category_id),
        super_category_name: '',
        category_name: '',
        sub_category_name: '',
      },
    ];
  }
  return [];
}

/** Persist the category rows and mirror the primary row into the flat single
 * fields so category-unaware consumers (pod gate, finance, legacy reads) keep
 * working. */
function applyCategories(doc: IInventoryProduct, input: any) {
  const rows = toCategoryRows(input);
  if (rows.length === 0) return;
  doc.categories = rows;
  doc.super_category_id = rows[0].super_category_id;
  doc.category_id = rows[0].category_id;
  doc.sub_category_id = rows[0].sub_category_id;
}

const DELIVERY_TARGETS = new Set(['HOST', 'VENUE', 'SHIPROCKET']);
const resolveDeliveryTarget = (value: unknown) =>
  (DELIVERY_TARGETS.has(value as string) ? value : 'HOST') as IInventoryProduct['delivery_target'];

/** Persist per-variant rows and mirror the first variant into the product's flat
 * fields (price/stock/color/size/images) so variant-unaware consumers — buyer
 * pages, orders, stock — keep working. Total stock = sum of variant stock. */
/** Product-level option definitions (e.g. Size → [S,M,L]); variants are their
 * combinations. Drops options without a name and blank values. */
function toProductOptions(input: any) {
  const raw = Array.isArray(input.options) ? input.options : [];
  return raw
    .filter((option: any) => option && cleanText(option.name, 60))
    .map((option: any) => ({
      name: cleanText(option.name, 60),
      values: (Array.isArray(option.values) ? option.values : [])
        .map((value: any) => cleanText(value, 120))
        .filter(Boolean),
    }));
}

/** Stable identity for a variant across edits: its option combination (falling
 * back to the label for legacy flat variants). */
function variantComboKey(v: any): string {
  const combo = (Array.isArray(v?.option_values) ? v.option_values : [])
    .filter((o: any) => o && (o.name || o.value))
    .map((o: any) => `${String(o.name ?? '').trim()}=${String(o.value ?? '').trim()}`.toLowerCase())
    .sort()
    .join('|');
  return combo || String(v?.option_label ?? '').trim().toLowerCase();
}

function applyVariants(doc: IInventoryProduct, input: any) {
  doc.options = toProductOptions(input) as IInventoryProduct['options'];
  if (!Array.isArray(input.variants) || input.variants.length === 0) return;
  // Preserve each variant's identity (_id + sku) and its forward counters
  // across edits by matching on the option combination — otherwise every save
  // would mint new ids and dangle any order/analytics references.
  const existingByKey = new Map<string, any>(
    ((doc.variants as any[]) ?? []).map((v: any) => [variantComboKey(v), v])
  );
  const variants = input.variants.map((v: any) => {
    const previous = existingByKey.get(variantComboKey(v));
    return {
      ...(previous?._id ? { _id: previous._id } : {}),
      option_label: cleanText(v.option_label, 120),
      option_values: Array.isArray(v.option_values)
        ? v.option_values
            .filter((o: any) => o && (o.name || o.value))
            .map((o: any) => ({ name: cleanText(o.name, 60), value: cleanText(o.value, 120) }))
        : [],
      sku: (cleanText(v.sku, 60) || previous?.sku || randomSku()).toUpperCase(),
      color: cleanText(v.color, 80),
      size_label: cleanText(v.size_label, 120),
      description: cleanText(v.description, 4000),
      unit_cost: Number(v.unit_cost) || 0,
      // An MRP the form did not send is kept: the pet store's listing editor
      // sets it, and a partner re-saving the listing must not wipe it.
      mrp: v.mrp === undefined || v.mrp === null ? Number(previous?.mrp ?? 0) : Number(v.mrp) || 0,
      inventory_count: Number(v.inventory_count) || 0,
      images: Array.isArray(v.images) ? v.images.filter(Boolean) : [],
      height_cm: Number(v.height_cm) || 0,
      breadth_cm: Number(v.breadth_cm) || 0,
      length_cm: Number(v.length_cm) || 0,
      weight_kg: Number(v.weight_kg) || 0,
      view_count: Number(previous?.view_count ?? 0),
      click_count: Number(previous?.click_count ?? 0),
    };
  });
  doc.variants = variants as IProductVariant[];
  const primary = variants[0];
  doc.unit_cost = primary.unit_cost;
  doc.purchase_price = primary.unit_cost;
  doc.selling_price = primary.unit_cost;
  doc.inventory_count = variants.reduce((sum: number, v: { inventory_count: number }) => sum + v.inventory_count, 0);
  doc.color = primary.color;
  doc.size_label = primary.size_label;
  doc.height_cm = primary.height_cm;
  doc.breadth_cm = primary.breadth_cm;
  doc.length_cm = primary.length_cm;
  doc.weight_kg = primary.weight_kg;
  if (primary.images.length) {
    doc.images = primary.images;
    doc.image_url = primary.images[0];
  }
}

function applyListingFields(doc: IInventoryProduct, input: any, user: AuthUser | null) {
  const images = listingImages(input);
  if (input.brand_id !== undefined) doc.brand_id = toOid(input.brand_id);
  applyCategories(doc, input);
  doc.product_name = cleanText(input.product_name, 200);
  doc.short_description = cleanText(input.description, 220);
  doc.description = cleanText(input.description);
  doc.image_url = images[0] ?? '';
  doc.images = images;
  doc.inventory_count = Number(input.inventory_count) || 0;
  doc.unit_cost = Number(input.unit_cost) || 0;
  doc.purchase_price = Number(input.unit_cost) || 0;
  doc.selling_price = Number(input.unit_cost) || 0;
  doc.is_duncit_delivery_partner = !!input.is_duncit_delivery_partner;
  doc.size_label = cleanText(input.size_label, 120);
  doc.height_cm = Number(input.height_cm) || 0;
  doc.length_cm = Number(input.length_cm) || 0;
  doc.breadth_cm = Number(input.breadth_cm) || 0;
  doc.weight_kg = Number(input.weight_kg) || 0;
  applyPackagingFields(doc, input);
  doc.color = cleanText(input.color, 80);
  applyVariants(doc, input);
  doc.commission_pct = Number(input.commission_pct) || 5;
  doc.delivery_target = resolveDeliveryTarget(input.delivery_target);
  doc.free_delivery_above = toNullableAmount(input.free_delivery_above);
  if (input.pickup_location_id !== undefined) doc.pickup_location_id = toOid(input.pickup_location_id);
  const info = userInfo(user);
  doc.last_updated_by_id = info.id;
}

/** The packaging values beyond the four dimensions, as a listing form sends them. */
function applyPackagingFields(doc: IInventoryProduct, input: any) {
  if (input.package_type != null) doc.package_type = input.package_type;
  if (input.hsn_code != null) doc.hsn_code = cleanText(input.hsn_code, 8);
  if (input.is_fragile != null) doc.is_fragile = !!input.is_fragile;
  if (input.is_liquid != null) doc.is_liquid = !!input.is_liquid;
  if (input.shelf_life_days !== undefined) doc.shelf_life_days = input.shelf_life_days ?? null;
  if (input.mrp != null) doc.mrp = Number(input.mrp) || 0;
  // The GST rate ShipRocket prints on the invoice, beside the HSN code.
  if (input.tax_percent != null) doc.tax_percent = Math.min(100, Math.max(0, Number(input.tax_percent) || 0));
}

/** The brand's display name, copied onto the product so tables and the store's Brand facet can read it. */
async function brandNameOf(brandId: unknown): Promise<string> {
  let id = '';
  if (brandId instanceof Types.ObjectId) id = brandId.toHexString();
  else if (typeof brandId === 'string') id = brandId;
  if (!Types.ObjectId.isValid(id)) return '';
  const brand = await EcommBrandModel.findById(id).select('brand_name').lean();
  return brand?.brand_name ?? '';
}

/** Brand is required: a product with no brand reads blank in every table and on the store's Brand filter. */
async function ensureBrandName(doc: IInventoryProduct) {
  if (!String(doc.brand_name ?? '').trim() && doc.brand_id) doc.brand_name = await brandNameOf(doc.brand_id);
  if (!String(doc.brand_name ?? '').trim()) {
    throw new GraphQLError('Enter the brand this product is sold under', { extensions: { code: 'BAD_USER_INPUT' } });
  }
}

/**
 * The checks a catalogue save ends with: MRP against price, and the brand —
 * required on a new product and whenever an edit sets it (it may not be
 * cleared). An older product saved without one stays editable (a stock
 * change must not demand a brand); it still gets the brand record's name.
 */
async function assertProductSaveable(doc: IInventoryProduct, brandRequired: boolean) {
  if (brandRequired) await ensureBrandName(doc);
  else if (!String(doc.brand_name ?? '').trim() && doc.brand_id) doc.brand_name = await brandNameOf(doc.brand_id);
  assertMrp(doc.unit_cost, doc.mrp);
}

/* ---- Allowlists for the shared table engine (DUNCIT TABLE CONTRACT v1) ---- */

/** inventoryProductsTable — Products portal catalogue: the Duncit list
 * (ownership=DUNCIT) and one brand's full list (ownership=BRAND + brand_id),
 * every listing_review_status included. */
const INVENTORY_PRODUCT_TABLE_CONFIG: TableEntityConfig = {
  searchFields: ['product_name', 'sku', 'tags', 'brand_name'],
  sortFields: {
    product_name: 'product_name',
    sku: 'sku',
    brand_name: 'brand_name',
    selling_price: 'selling_price',
    inventory_count: 'inventory_count',
    status: 'status',
    is_active: 'is_active',
    listing_review_status: 'listing_review_status',
    commission_pct: 'commission_pct',
    created_at: 'created_at',
    updated_at: 'updated_at',
  },
  filterFields: {
    product_name: { type: 'string' },
    listing_review_status: { type: 'enum' },
    commission_pct: { type: 'number' },
    status: { type: 'enum' },
    ownership: { type: 'enum' },
    visibility: { type: 'enum' },
    is_active: { type: 'boolean' },
    pod_available: { type: 'boolean' },
    brand_name: { type: 'string' },
    // brand_id is an ObjectId path — Mongoose casts the hex string on find().
    // Use op 'eq'/'in' only: a 'contains' regex CastErrors on an ObjectId path.
    brand_id: { type: 'string' },
    sku: { type: 'string' },
    selling_price: { type: 'number' },
    inventory_count: { type: 'number' },
    created_at: { type: 'date' },
  },
  defaultSort: { product_name: 1 },
};

/** marketplaceBrandProductsTable — one brand's approved storefront products. */
const MARKETPLACE_BRAND_PRODUCT_TABLE_CONFIG: TableEntityConfig = {
  searchFields: ['product_name', 'sku'],
  sortFields: {
    product_name: 'product_name',
    sku: 'sku',
    selling_price: 'selling_price',
    inventory_count: 'inventory_count',
    commission_pct: 'commission_pct',
    created_at: 'created_at',
  },
  filterFields: {
    product_name: { type: 'string' },
    sku: { type: 'string' },
    selling_price: { type: 'number' },
    commission_pct: { type: 'number' },
    created_at: { type: 'date' },
  },
  defaultSort: { product_name: 1 },
};

/** productListingRequestsTable — partner listing review inbox (status toggle). */
const PRODUCT_LISTING_REQUEST_TABLE_CONFIG: TableEntityConfig = {
  searchFields: ['product_name', 'sku', 'brand_name', 'listing_submitted_by_name'],
  sortFields: {
    product_name: 'product_name',
    listing_submitted_by_name: 'listing_submitted_by_name',
    inventory_count: 'inventory_count',
    unit_cost: 'unit_cost',
    commission_pct: 'commission_pct',
    delivery_target: 'delivery_target',
    // The table's Status column shows the review status, not the product lifecycle status.
    status: 'listing_review_status',
    created_at: 'created_at',
  },
  filterFields: {
    product_name: { type: 'string' },
    inventory_count: { type: 'number' },
    listing_review_status: { type: 'enum' },
    delivery_target: { type: 'enum' },
    commission_pct: { type: 'number' },
    created_at: { type: 'date' },
  },
  defaultSort: { created_at: -1 },
};

/** myProductListingsTable — a partner's own listings (old client-side controls). */
const MY_PRODUCT_LISTING_TABLE_CONFIG: TableEntityConfig = {
  searchFields: ['product_name', 'description', 'size_label', 'color'],
  sortFields: {
    product_name: 'product_name',
    selling_price: 'selling_price',
    unit_cost: 'unit_cost',
    inventory_count: 'inventory_count',
    listing_review_status: 'listing_review_status',
    delivery_target: 'delivery_target',
    created_at: 'created_at',
    updated_at: 'updated_at',
  },
  filterFields: {
    product_name: { type: 'string' },
    unit_cost: { type: 'number' },
    listing_review_status: { type: 'enum' },
    delivery_target: { type: 'enum' },
    status: { type: 'enum' },
    inventory_count: { type: 'number' },
    updated_at: { type: 'date' },
  },
  defaultSort: { updated_at: -1 },
};

/** Canonical match-nothing mongo filter ($in: [] matches no document). */
const MATCH_NOTHING = { _id: { $in: [] as never[] } };

function applyInput(target: any, input: any) {
  for (const field of TRACKED_FIELDS) {
    if (input[field] === undefined) continue;
    if (field === 'expiry_date' || field === 'manufacturing_date') {
      target[field] = input[field] ? new Date(input[field]) : null;
    } else if (field === 'sku') {
      target.sku = String(input.sku).trim().toUpperCase();
    } else if (field === 'pickup_location_id') {
      target.pickup_location_id = toOid(input.pickup_location_id);
    } else {
      target[field] = input[field];
    }
  }
}

/** Every Duncit-owned product must ship from a Duncit warehouse (a
 * BrandPickupLocation with owner_kind DUNCIT). The warehouse pincode is the
 * ShipRocket rate/shipment origin, so a missing/invalid one is a hard error. */
async function assertDuncitWarehouse(pickupLocationId: IdLike) {
  const id = pickupLocationId ? String(pickupLocationId) : '';
  if (!id || !Types.ObjectId.isValid(id)) {
    throw new GraphQLError('A pickup address is required', {
      extensions: { code: 'BAD_USER_INPUT' },
    });
  }
  const warehouse = await BrandPickupLocationModel.findById(id).select('owner_kind is_active');
  if (warehouse?.owner_kind !== 'DUNCIT') {
    throw new GraphQLError('Select a valid Duncit pickup address', {
      extensions: { code: 'BAD_USER_INPUT' },
    });
  }
  if (warehouse.is_active === false) {
    throw new GraphQLError('This pickup address is disabled — enable it under Duncit Pickup Addresses, or choose another one', {
      extensions: { code: 'BAD_USER_INPUT' },
    });
  }
}

/** How many units of a listing can still be sold. Exported because the crossing
 * a caller measures has to be measured the same way this module does. */
export const availableOf = (doc: { inventory_count?: number; requested_count?: number; reserved_count?: number }) =>
  Math.max(0, (doc.inventory_count ?? 0) - (doc.requested_count ?? 0) - (doc.reserved_count ?? 0));

/** The slice of a product a WhatsApp to its owner reads. */
export interface ProductWaSubject {
  _id: unknown;
  product_name: string;
  brand_id?: Types.ObjectId | null;
  brand_name?: string;
  listing_submitted_by_id?: string | null;
  listing_submitted_by_name?: string;
}

/**
 * Tell the listing's owner about their own product, on both channels.
 *
 * The approval and both stock crossings name the same three things —
 * recipient, product, brand — so they resolve them once here; the
 * point-of-sale decrement that empties a product lives in
 * productOrder.service and imports this rather than keeping a second answer to
 * "who owns this listing".
 *
 * It used to be WhatsApp only, which is why the name said so. Stock running out
 * stops a product selling, and the person who can fix that is the one least
 * likely to be watching WhatsApp — so `notifyEvent` sends
 * `ecomm-product-added`, `ecomm-stock-low` and `ecomm-stock-out` off the same
 * values.
 */
export async function notifyProductOwner(
  product: ProductWaSubject,
  event: string,
  /** The template's last value: units added or left, or a decline's reason. */
  detail: number | string,
  /** The product by default — one "product added" per listing. A stock
   * crossing passes its own, because a product can run low again next month. */
  entityId: string = String(product._id)
) {
  const ownerId = product.listing_submitted_by_id;
  if (!ownerId || !Types.ObjectId.isValid(ownerId)) return;
  // The phone AND address fields are selected explicitly: the funnel reads the
  // number and `notifyEvent` reads the address off this document, so a narrower
  // projection skips every send silently.
  const owner = await UserModel.findById(ownerId)
    .select('profile.first_name profile.last_name auth.email auth.phone communication.whatsapp')
    .lean();
  if (!owner) return;
  const name =
    `${owner.profile?.first_name ?? ''} ${owner.profile?.last_name ?? ''}`.trim() ||
    (product.listing_submitted_by_name ?? '');
  const brand = product.brand_id
    ? await EcommBrandModel.findById(product.brand_id).select('brand_name').lean()
    : null;
  await notifyLater({
    event,
    entityId,
    user: owner,
    name,
    params: [name, product.product_name, brand?.brand_name || (product.brand_name ?? ''), String(detail)],
  });
}

/** The in-app half of a stock alert. Best-effort on its own so a notification
 * failure never costs the owner the email that follows it. */
async function pushStockAlert(doc: IInventoryProduct, title: string, body: string) {
  await notificationService
    .create({
      scope: 'USER',
      target_user_ids: [String(doc.listing_submitted_by_id)],
      title,
      body,
      silent: false,
    })
    .catch((error) => {
      logs.server.error('inventory', 'pushStockAlert', {
        error,
        msg: 'stock notify failed',
        product_id: String(doc._id),
      });
    });
}

/**
 * The two stock crossings the listing owner is told about.
 *
 * Checked together because every write that can cause one can cause the other,
 * and because a crossing is a TRANSITION, not a state: `beforeAvailable` is
 * read by the caller before its write, so a product that was already empty
 * never mails its owner a second time. Available — not `inventory_count` — is
 * the number, because units committed to a pod cannot be sold either.
 *
 * Low stock is opt-in per listing (`notify_low_stock`). Running out is not: a
 * product that can no longer be sold is the owner's problem whether or not they
 * asked to hear about it, and it is the one they can still fix. Hitting zero
 * also crosses the low mark, so it returns rather than sending both.
 *
 * Exported because the counters move from four other modules — a shop order, a
 * pod reserving units, the partner's own quantity edit, an admin stock
 * movement — and this used to fire from exactly one of them.
 *
 * Best-effort: a notify hiccup never fails the stock write that caused it.
 */
export async function notifyStockCrossings(doc: IInventoryProduct, beforeAvailable: number) {
  if (!doc.listing_submitted_by_id) return;
  const afterAvailable = availableOf(doc);
  if (beforeAvailable > 0 && afterAvailable <= 0) {
    await pushStockAlert(doc, 'Out of stock', `${doc.product_name} is out of stock — it can no longer be sold.`);
    await notifyProductOwner(doc, 'ECOMM_STOCK_OUT', afterAvailable, transitionEntityId(String(doc._id)));
    return;
  }
  if (!doc.notify_low_stock) return;
  const threshold = doc.low_stock_alert ?? 0;
  if (!(beforeAvailable > threshold && afterAvailable <= threshold)) return;
  await pushStockAlert(
    doc,
    'Low stock alert',
    `${doc.product_name} is low on stock — ${afterAvailable} left (alert at ${threshold}).`
  );
  await notifyProductOwner(doc, 'ECOMM_STOCK_LOW', afterAvailable, transitionEntityId(String(doc._id)));
}

/** Validate and apply the reviewer's commission override; a missing value
 * leaves the listing's current commission untouched. */
function applyReviewCommission(doc: IInventoryProduct, commissionPct: number | null | undefined) {
  if (commissionPct === undefined || commissionPct === null) return;
  const commission = Number(commissionPct);
  if (!Number.isFinite(commission) || commission < 5 || commission > 50) {
    throw new GraphQLError('Commission must be between 5% and 50%', { extensions: { code: 'BAD_USER_INPUT' } });
  }
  doc.commission_pct = commission;
}

/** Tell the partner the review outcome — they previously had to poll their
 * table. Best-effort: a notify hiccup never fails the review. */
async function notifyListingReviewOutcome(doc: IInventoryProduct, approved: boolean) {
  const reviewTitle = approved ? 'Product approved' : 'Product listing declined';
  const declineSuffix = doc.listing_review_notes ? ` — ${doc.listing_review_notes}` : '.';
  const reviewBody = approved
    ? `${doc.product_name} is approved and can now be stocked into pods.`
    : `${doc.product_name} was declined${declineSuffix}`;
  await notificationService
    .create({
      scope: 'USER',
      target_user_ids: [String(doc.listing_submitted_by_id)],
      title: reviewTitle,
      body: reviewBody,
      silent: false,
    })
    .catch((error) => {
      logs.server.error('inventory', 'reviewProductListing', {
        error,
        msg: 'review notify failed',
        product_id: String(doc._id),
      });
    });
}

/**
 * Tell the listing's owner their product was switched off or back on. A pause
 * takes the product out of the shop, the brand storefront and the pod product
 * picker, so it can never be a silent change — and both portals that flip it
 * (the partner's own toggle and the staff one) come through here, so neither
 * can be the one that forgets.
 *
 * A Duncit-catalogue product has no partner owner, so there is nobody to write
 * to. Best-effort otherwise: a mail hiccup must not fail the toggle itself.
 */
async function notifyProductActiveChange(doc: IInventoryProduct, active: boolean) {
  const ownerId = doc.listing_submitted_by_id;
  if (!ownerId || !Types.ObjectId.isValid(ownerId)) return;
  const owner = await UserModel.findById(ownerId)
    .select('profile.first_name profile.last_name auth.email')
    .lean();
  if (!owner) return;
  const name =
    `${owner.profile?.first_name ?? ''} ${owner.profile?.last_name ?? ''}`.trim() ||
    (doc.listing_submitted_by_name ?? '');
  const slug = active ? 'product-activated' : 'product-deactivated';
  try {
    // Sent whether or not the account carries an address: sendEmail records a
    // FAILED row for an empty recipient, so a product pulled from the shop with
    // nobody told shows up in Emails > Logs instead of leaving no trace at all.
    await sendEmail({
      to: owner.auth?.email ?? '',
      subject: active
        ? `${doc.product_name} is active on Duncit again`
        : `${doc.product_name} has been deactivated`,
      template: slug,
      category: 'notification',
      vars: { name, product_name: doc.product_name ?? '' },
    });
  } catch (error) {
    logs.server.warn('inventory', 'notifyProductActiveChange', {
      error,
      slug,
      msg: `email failed for ${slug}`,
      product_id: String(doc._id),
    });
  }
}

export const inventoryService = {
  async generateSku() {
    return generateUniqueSku();
  },

  async list(filter?: { search?: string; activeOnly?: boolean; status?: string; ownership?: string }) {
    const q: any = {};
    if (filter?.activeOnly) q.is_active = true;
    if (filter?.status) q.status = filter.status;
    if (filter?.ownership) q.ownership = filter.ownership;
    if (filter?.search) {
      const r = new RegExp(filter.search.replace(/[.*+?^${}()|[\]\\]/g, String.raw`\$&`), 'i');
      q.$or = [{ product_name: r }, { sku: r }, { tags: r }, { brand_name: r }];
    }
    const docs = await InventoryProductModel.find(q).sort({ product_name: 1 });
    return docs.map(inventoryProductToPub);
  },

  /** Server-side table page for the inventoryProductsTable query. */
  async table(input?: TableQueryInput | null) {
    const { docs, total, page, page_size } = await runTableQuery<IInventoryProduct>(
      InventoryProductModel,
      {},
      input,
      INVENTORY_PRODUCT_TABLE_CONFIG
    );
    return { rows: docs.map(inventoryProductToPub), total, page, page_size };
  },

  /** Approved products of one external brand — the e-commerce marketplace list.
   * A deactivated brand shows no products (its storefront is hidden). */
  async listMarketplaceBrandProducts(brandId: string) {
    if (!Types.ObjectId.isValid(brandId)) return [];
    const brand = await EcommBrandModel.findById(brandId).select('is_active status');
    if (!brand || brand.is_active === false || brand.status !== 'APPROVED') return [];
    const docs = await InventoryProductModel.find({
      brand_id: new Types.ObjectId(brandId),
      ownership: 'BRAND',
      listing_review_status: 'APPROVED',
    }).sort({ product_name: 1 });
    return docs.map(inventoryProductToPub);
  },

  /** Server-side table page for the marketplaceBrandProductsTable query. Mirrors
   * listMarketplaceBrandProducts' scope: an invalid, missing, deactivated or
   * un-approved brand yields an empty page. */
  async marketplaceBrandProductsTable(brandId: string, input?: TableQueryInput | null) {
    let scope: Record<string, unknown> = MATCH_NOTHING;
    if (Types.ObjectId.isValid(brandId)) {
      const brand = await EcommBrandModel.findById(brandId).select('is_active status');
      if (brand && brand.is_active !== false && brand.status === 'APPROVED') {
        scope = {
          brand_id: new Types.ObjectId(brandId),
          ownership: 'BRAND',
          listing_review_status: 'APPROVED',
        };
      }
    }
    const { docs, total, page, page_size } = await runTableQuery<IInventoryProduct>(
      InventoryProductModel,
      scope,
      input,
      MARKETPLACE_BRAND_PRODUCT_TABLE_CONFIG
    );
    return { rows: docs.map(inventoryProductToPub), total, page, page_size };
  },

  async listProductRequests(status?: string | null) {
    const q: any = { listing_submitted_by_id: { $exists: true, $nin: [null, ''] } };
    if (status) q.listing_review_status = status;
    const docs = await InventoryProductModel.find(q).sort({ created_at: -1 }).limit(300);
    return docs.map(inventoryProductToPub);
  },

  /** Server-side table page for the productListingRequestsTable query. */
  async productListingRequestsTable(input?: TableQueryInput | null) {
    const { docs, total, page, page_size } = await runTableQuery<IInventoryProduct>(
      InventoryProductModel,
      { listing_submitted_by_id: { $exists: true, $nin: [null, ''] } },
      input,
      PRODUCT_LISTING_REQUEST_TABLE_CONFIG
    );
    return { rows: docs.map(inventoryProductToPub), total, page, page_size };
  },

  async listMyProductListings(user: AuthUser | null, brandId?: string | null) {
    if (!user) throw new GraphQLError('Authentication required', { extensions: { code: 'UNAUTHENTICATED' } });
    const q: any = { listing_submitted_by_id: user.id };
    if (brandId && Types.ObjectId.isValid(brandId)) q.brand_id = new Types.ObjectId(brandId);
    const docs = await InventoryProductModel.find(q).sort({ updated_at: -1 }).limit(200);
    return docs.map(inventoryProductToPub);
  },

  /** Server-side table page for the myProductListingsTable query. The owner
   * scope goes through runTableQuery's baseFilter ($and-merged), so client
   * filters can never widen it to another partner's listings. */
  async myProductListingsTable(
    user: AuthUser | null,
    brandId?: string | null,
    input?: TableQueryInput | null
  ) {
    if (!user) throw new GraphQLError('Authentication required', { extensions: { code: 'UNAUTHENTICATED' } });
    const scope: Record<string, unknown> = { listing_submitted_by_id: user.id };
    if (brandId && Types.ObjectId.isValid(brandId)) scope.brand_id = new Types.ObjectId(brandId);
    const { docs, total, page, page_size } = await runTableQuery<IInventoryProduct>(
      InventoryProductModel,
      scope,
      input,
      MY_PRODUCT_LISTING_TABLE_CONFIG
    );
    return { rows: docs.map(inventoryProductToPub), total, page, page_size };
  },

  async listAvailablePodProducts(filter?: {
    super_category_id?: string | null;
    category_id?: string | null;
    sub_category_id?: string | null;
    delivery_pincode?: string | null;
  }) {
    const q: any = {
      is_active: true,
      status: 'ACTIVE',
      pod_available: true,
      listing_review_status: 'APPROVED',
    };
    // Approved products only surface in pods of a matching category level. The
    // pod editors additionally filter the picker client-side by the club's
    // Super + Sub (see @duncit/pod-form productMatchesClub).
    for (const key of ['super_category_id', 'category_id', 'sub_category_id'] as const) {
      const value = filter?.[key];
      if (value && Types.ObjectId.isValid(value)) q[key] = new Types.ObjectId(value);
    }
    // The pod shop follows the brand: a product shows only while its brand is
    // LIVE — approved, active and integrations ready (`live`, derived on every
    // brand save). A paused, withdrawn, rejected or integration-pending brand
    // takes its products out of the picker with it.
    // Duncit-owned products (no brand_id) are unaffected by the $nin.
    const hiddenBrands = await EcommBrandModel.find({ live: { $ne: true } })
      .select('_id')
      .lean();
    const hiddenIds: Types.ObjectId[] = hiddenBrands.map((b) => b._id);
    // The Pod Shop passes the buyer's "Deliver to" pincode: a brand whose
    // delivery area leaves it out hides its products for that buyer.
    const pincode = String(filter?.delivery_pincode ?? '').trim();
    if (BRAND_PINCODE.test(pincode)) {
      hiddenIds.push(...(await brandDeliveryPincodeService.brandsNotDeliveringTo(pincode)));
    }
    if (hiddenIds.length > 0) {
      q.brand_id = { $nin: hiddenIds };
    }
    const docs = await InventoryProductModel.find(q).sort({ product_name: 1 }).limit(300);
    const podAvailability = await this.podAvailabilityByProduct(docs.map((d) => String(d._id)));
    return docs.map((d) => ({
      ...inventoryProductToPub(d),
      pod_available_count: podAvailability.get(String(d._id)) ?? 0,
    }));
  },

  /** Sum of available units (quantity − sold) across all live pods, per product
   * id, in a single query — powers the Pod Shop out-of-stock signal for the whole
   * list. A product with 0 here is out of stock in pods even if its catalogue has
   * inventory. "Live" matches podsForProduct: enabled, active, not pending, future. */
  async podAvailabilityByProduct(productIds: string[]): Promise<Map<string, number>> {
    const byProduct = new Map<string, number>();
    if (productIds.length === 0) return byProduct;
    const wanted = new Set(productIds);
    const pods = await PodModel.find({
      'product_requests.product_id': { $in: productIds },
      products_enabled: true,
      is_active: true,
      ...POD_VISIBLE_FILTER,
      venue_approval_status: { $ne: 'PENDING' },
      pod_date_time: { $gte: new Date() },
    })
      .select('product_requests')
      .lean();
    for (const pod of pods as any[]) {
      for (const req of pod.product_requests ?? []) {
        const pid = String(req.product_id);
        if (!wanted.has(pid)) continue;
        const avail = Math.max(0, Number(req.quantity ?? 0) - Number(req.sold_count ?? 0));
        byProduct.set(pid, (byProduct.get(pid) ?? 0) + avail);
      }
    }
    return byProduct;
  },

  async getById(id: string) {
    const doc = await InventoryProductModel.findById(id);
    return doc ? inventoryProductToPub(doc) : null;
  },

  /** Increment a product's buyer-view counter (best-effort, forward-only). */
  async recordProductView(id: string) {
    if (!Types.ObjectId.isValid(id)) return false;
    await InventoryProductModel.updateOne({ _id: id }, { $inc: { view_count: 1 } });
    return true;
  },

  /** Increment a product's click counter (+ the specific variant's, when given). */
  async recordProductClick(id: string, variantId?: string | null) {
    if (!Types.ObjectId.isValid(id)) return false;
    const inc: Record<string, number> = { click_count: 1 };
    const options: Record<string, unknown> = {};
    if (variantId && Types.ObjectId.isValid(variantId)) {
      inc['variants.$[v].click_count'] = 1;
      options.arrayFilters = [{ 'v._id': new Types.ObjectId(variantId) }];
    }
    await InventoryProductModel.updateOne({ _id: id }, { $inc: inc }, options);
    return true;
  },

  /** Brand-admin analytics for one owned product: orders/units/earnings +
   * purchase locations + per-variant purchases, from order data; plus the
   * forward-tracked view/click counters. */
  async myProductAnalytics(id: string, user: AuthUser | null) {
    await requireEcommManager(user);
    const doc = await ownedListing(id, user);
    const productId = String(doc._id);
    const orders = await ProductOrderModel.find({ 'line_items.product_id': doc._id })
      .select('line_items shipping_address')
      .lean();

    let unitsSold = 0;
    let gross = 0;
    let orderCount = 0;
    const variantStats = new Map<string, any>();
    const locationStats = new Map<string, any>();

    for (const order of orders) {
      const lines = (order.line_items ?? []).filter((line: any) => String(line.product_id) === productId);
      if (lines.length === 0) continue;
      orderCount += 1;
      const addr = order.shipping_address as any;
      const location = addr?.city || addr?.state || 'Unknown';
      const locBucket = locationStats.get(location) ?? { location, units_sold: 0, orders: 0 };
      locBucket.orders += 1;
      for (const line of lines) {
        unitsSold += line.qty;
        gross += line.gross;
        locBucket.units_sold += line.qty;
        const vid = String(line.variant_id ?? '');
        const vStat = variantStats.get(vid) ?? { variant_id: vid, variant_label: line.variant_label || 'Default', units_sold: 0, orders: 0, views: 0, clicks: 0 };
        vStat.units_sold += line.qty;
        vStat.orders += 1;
        variantStats.set(vid, vStat);
      }
      locationStats.set(location, locBucket);
    }

    // Merge per-variant view/click counters from the product's variant subdocs.
    for (const variant of doc.variants ?? []) {
      const vid = String(variant._id);
      const vStat = variantStats.get(vid) ?? { variant_id: vid, variant_label: variant.option_label || 'Default', units_sold: 0, orders: 0, views: 0, clicks: 0 };
      vStat.views = variant.view_count ?? 0;
      vStat.clicks = variant.click_count ?? 0;
      variantStats.set(vid, vStat);
    }

    const commissionPct = Math.min(100, Math.max(0, Number(doc.commission_pct) || 0));
    const linkedPods = await PodModel.countDocuments({ 'product_requests.product_id': doc._id });

    return {
      product_id: productId,
      total_views: doc.view_count ?? 0,
      total_clicks: doc.click_count ?? 0,
      orders: orderCount,
      units_sold: unitsSold,
      gross_revenue: round2(gross),
      total_earning: round2(gross * (1 - commissionPct / 100)),
      currency_symbol: '₹',
      linked_pods: linkedPods,
      locations: [...locationStats.values()],
      variants: [...variantStats.values()],
    };
  },

  async submitProductListing(input: any, user: AuthUser | null) {
    const actor = await requireEcommManager(user);
    validateProductListingInput(input);
    await assertListingBrandOwned(actor, input.brand_id);
    moderationService.assertProductCleanOrThrow(productModerationInput(input));
    await assertBrandActive(input.brand_id);
    await assertBrandWarehouse(input.pickup_location_id, input.brand_id);
    const info = userInfo(actor);
    const sku = await generateUniqueSku();
    const images = listingImages(input);
    const categoryRows = toCategoryRows(input);
    const primaryCategory = categoryRows[0] ?? {};
    const doc = await InventoryProductModel.create({
      product_name: cleanText(input.product_name, 200),
      sku,
      brand_id: toOid(input.brand_id),
      categories: categoryRows,
      super_category_id: primaryCategory.super_category_id ?? null,
      category_id: primaryCategory.category_id ?? null,
      sub_category_id: primaryCategory.sub_category_id ?? null,
      short_description: cleanText(input.description, 220),
      description: cleanText(input.description),
      image_url: images[0] ?? '',
      images,
      inventory_count: Number(input.inventory_count) || 0,
      unit_cost: Number(input.unit_cost) || 0,
      purchase_price: Number(input.unit_cost) || 0,
      selling_price: Number(input.unit_cost) || 0,
      vendor_name: info.name,
      supplier_contact: actor.email ?? '',
      status: 'DRAFT',
      visibility: 'INTERNAL',
      is_active: false,
      pod_available: false,
      host_request_allowed: false,
      delivery_available: true,
      listing_review_status: 'PENDING',
      listing_submitted_by_id: info.id,
      listing_submitted_by_name: info.name,
      is_duncit_delivery_partner: !!input.is_duncit_delivery_partner,
      ownership: 'BRAND',
      size_label: cleanText(input.size_label, 120),
      height_cm: Number(input.height_cm) || 0,
      length_cm: Number(input.length_cm) || 0,
      breadth_cm: Number(input.breadth_cm) || 0,
      weight_kg: Number(input.weight_kg) || 0,
      package_type: input.package_type ?? 'BOX',
      hsn_code: cleanText(input.hsn_code, 8),
      is_fragile: !!input.is_fragile,
      is_liquid: !!input.is_liquid,
      shelf_life_days: input.shelf_life_days ?? null,
      mrp: Number(input.mrp) || 0,
      tax_percent: Math.min(100, Math.max(0, Number(input.tax_percent) || 0)),
      brand_name: await brandNameOf(input.brand_id),
      color: cleanText(input.color, 80),
      commission_pct: Number(input.commission_pct) || 5,
      delivery_target: resolveDeliveryTarget(input.delivery_target),
      free_delivery_above: toNullableAmount(input.free_delivery_above),
      pickup_location_id: toOid(input.pickup_location_id),
      last_updated_by_id: info.id,
    });
    if (Array.isArray(input.variants) && input.variants.length) {
      applyVariants(doc, input);
      await doc.save();
    }
    await logActivity(doc._id, actor, 'CREATE', ['partner_listing'], 'Partner product listing submitted');
    return inventoryProductToPub(doc);
  },

  async updateMyProductListing(id: string, input: any, user: AuthUser | null) {
    const actor = await requireEcommManager(user);
    validateProductListingInput(input);
    await assertListingBrandOwned(actor, input.brand_id);
    moderationService.assertProductCleanOrThrow(productModerationInput(input));
    await assertBrandWarehouse(input.pickup_location_id, input.brand_id);
    const doc = await ownedListing(id, user);
    const before = doc.toObject();
    const beforeStock = {
      inventory_count: doc.inventory_count,
      reserved_count: doc.reserved_count,
      damaged_count: doc.damaged_count,
    };
    const beforeAvailable = availableOf(doc);
    applyListingFields(doc, input, user);
    doc.brand_name = await brandNameOf(doc.brand_id);
    doc.listing_review_status = 'PENDING';
    doc.listing_review_notes = '';
    doc.status = 'DRAFT';
    doc.visibility = 'INTERNAL';
    doc.is_active = false;
    doc.pod_available = false;
    doc.host_request_allowed = false;
    await doc.save();
    await logActivity(doc._id, user, 'UPDATE', changedFields(before, doc.toObject()), 'Partner listing updated for review');
    await recordStockChanges(doc, beforeStock, user);
    await notifyStockCrossings(doc, beforeAvailable);
    return inventoryProductToPub(doc);
  },

  async updateMyProductListingQuantity(id: string, inventoryCount: number, user: AuthUser | null) {
    await requireEcommManager(user);
    if (!Number.isInteger(inventoryCount) || inventoryCount < 0) {
      throw new GraphQLError('Quantity must be a whole number', { extensions: { code: 'BAD_USER_INPUT' } });
    }
    const doc = await ownedListing(id, user);
    const beforeStock = {
      inventory_count: doc.inventory_count,
      reserved_count: doc.reserved_count,
      damaged_count: doc.damaged_count,
    };
    const info = userInfo(user);
    const committedCount = Number(doc.requested_count || 0) + Number(doc.reserved_count || 0);
    if (inventoryCount < committedCount) {
      throw new GraphQLError(`Quantity cannot be less than ${committedCount} committed units`, { extensions: { code: 'BAD_USER_INPUT' } });
    }
    const beforeAvailable = availableOf(doc);
    doc.inventory_count = inventoryCount;
    doc.last_updated_by_id = info.id;
    await doc.save();
    await logActivity(doc._id, user, 'UPDATE', ['inventory_count'], 'Partner quantity updated');
    await recordStockChanges(doc, beforeStock, user);
    await notifyStockCrossings(doc, beforeAvailable);
    return inventoryProductToPub(doc);
  },

  /** Update a listing's low-stock threshold + notify toggle without re-triggering
   * approval (unlike updateMyProductListing, which resets to PENDING). */
  async updateMyProductSettings(
    id: string,
    lowStockAlert: number,
    notifyLowStock: boolean,
    user: AuthUser | null,
    returnWindowDays?: number | null,
    facts?: BuyerFactsInput
  ) {
    await requireEcommManager(user);
    if (!Number.isInteger(lowStockAlert) || lowStockAlert < 0) {
      throw new GraphQLError('Low-stock threshold must be a whole number', { extensions: { code: 'BAD_USER_INPUT' } });
    }
    const doc = await ownedListing(id, user);
    const info = userInfo(user);
    doc.low_stock_alert = lowStockAlert;
    doc.notify_low_stock = !!notifyLowStock;
    const fields = ['low_stock_alert', 'notify_low_stock'];
    if (returnWindowDays != null) {
      if (!Number.isInteger(returnWindowDays) || returnWindowDays < 0 || returnWindowDays > RETURN_WINDOW_MAX_DAYS) {
        throw new GraphQLError(`Return window must be 0–${RETURN_WINDOW_MAX_DAYS} days`, {
          extensions: { code: 'BAD_USER_INPUT' },
        });
      }
      // Applies to orders placed from now on — each order keeps the window it was bought under.
      doc.return_window_days = returnWindowDays;
      fields.push('return_window_days');
    }
    // Left out by an older app: what is on record stays.
    for (const [key, max] of BUYER_FACT_LIMITS) {
      const value = facts?.[key];
      if (value == null) continue;
      doc[key] = cleanText(value, max);
      fields.push(key);
    }
    doc.last_updated_by_id = info.id;
    await doc.save();
    await logActivity(doc._id, user, 'UPDATE', fields, 'Product settings updated');
    return inventoryProductToPub(doc);
  },

  async deleteMyProductListing(id: string, user: AuthUser | null) {
    await requireEcommManager(user);
    const doc = await ownedListing(id, user);
    // A listing that has been on the shop may have orders running: it goes
    // through a deletion request (warning, notice period, Products review).
    if (doc.listing_review_status === 'APPROVED') {
      throw new GraphQLError('This product is live on the shop — raise a deletion request instead', {
        extensions: { code: 'BAD_REQUEST' },
      });
    }
    doc.is_active = false;
    doc.status = 'ARCHIVED';
    doc.pod_available = false;
    doc.host_request_allowed = false;
    await doc.save();
    await logActivity(doc._id, user, 'DELETE', ['status', 'is_active'], 'Partner listing deleted');
    return true;
  },

  /** Partner self-service pause/resume of an owned listing. Pausing only flips
   * is_active (status stays ACTIVE), so it is reversible and distinguishable
   * from a deleted (ARCHIVED) listing; the shop, brand storefront and pod
   * product picker all hide it while paused. Placed orders are untouched. */
  async setMyProductListingActive(id: string, active: boolean, user: AuthUser | null) {
    await requireEcommManager(user);
    const doc = await ownedListing(id, user);
    if (active && doc.status === 'ARCHIVED') {
      throw new GraphQLError('This listing was deleted and cannot be reactivated', {
        extensions: { code: 'BAD_REQUEST' },
      });
    }
    if (active && doc.listing_review_status !== 'APPROVED') {
      throw new GraphQLError('Only an approved listing can be activated', {
        extensions: { code: 'BAD_REQUEST' },
      });
    }
    // Read before the flip: a toggle pressed twice on the same value is not a
    // change, and must not mail the owner again.
    const changed = doc.is_active !== active;
    doc.is_active = active;
    doc.last_updated_by_id = userInfo(user).id;
    await doc.save();
    await logActivity(
      doc._id,
      user,
      'UPDATE',
      ['is_active'],
      active ? 'Partner reactivated listing' : 'Partner temporarily deactivated listing'
    );
    if (changed) await notifyProductActiveChange(doc, active);
    return inventoryProductToPub(doc);
  },

  async reviewProductListing(
    id: string,
    status: string,
    notes: string | null | undefined,
    user: AuthUser | null,
    commissionPct?: number | null
  ) {
    if (status !== 'APPROVED' && status !== 'DENIED') {
      throw new GraphQLError('Review decision must be APPROVED or DENIED', { extensions: { code: 'BAD_USER_INPUT' } });
    }
    const doc = await InventoryProductModel.findById(id);
    if (!doc) throw new GraphQLError('Product listing request not found', { extensions: { code: 'NOT_FOUND' } });
    // Only partner-submitted listings go through review — the Duncit catalogue
    // must never be archived/unpublished by this mutation.
    if (!doc.listing_submitted_by_id) {
      throw new GraphQLError('This product is not a partner listing', { extensions: { code: 'BAD_USER_INPUT' } });
    }
    const info = userInfo(user);
    applyReviewCommission(doc, commissionPct);
    const approved = status === 'APPROVED';
    doc.listing_review_status = approved ? 'APPROVED' : 'DENIED';
    doc.listing_review_notes = cleanText(notes, 1000);
    doc.listing_reviewed_by_id = info.id;
    doc.status = approved ? 'ACTIVE' : 'ARCHIVED';
    doc.visibility = approved ? 'PUBLIC' : 'INTERNAL';
    doc.is_active = approved;
    doc.pod_available = approved;
    doc.host_request_allowed = approved;
    doc.last_updated_by_id = info.id;
    await doc.save();
    await logActivity(doc._id, user, approved ? 'RESTORE' : 'ARCHIVE', ['listing_review_status'], doc.listing_review_notes);
    await notifyListingReviewOutcome(doc, approved);
    // Only an approval puts the product on the shelf; a decline is not a
    // product added. A decline used to reach the in-app bell alone, so a brand
    // that was not watching never learned what to fix; it now carries the
    // reviewer's reason on email and WhatsApp, keyed per review.
    if (approved) await notifyProductOwner(doc, 'ECOMM_PRODUCT_ADDED', doc.inventory_count);
    else {
      await notifyProductOwner(
        doc,
        'ECOMM_PRODUCT_DECLINED',
        doc.listing_review_notes || '-',
        transitionEntityId(String(doc._id))
      );
    }
    return inventoryProductToPub(doc);
  },

  async create(input: any, user: AuthUser | null) {
    validateInput(input);
    const brand = await adminCreateBrand(input.brand_id);
    // A brand product ships from one of the brand's own approved warehouses; a
    // Duncit product from a Duncit one.
    if (brand) {
      if (!input.pickup_location_id) {
        throw new GraphQLError('Select the brand pickup address this product ships from', {
          extensions: { code: 'BAD_USER_INPUT' },
        });
      }
      await assertBrandWarehouse(input.pickup_location_id, brand._id);
    } else {
      await assertDuncitWarehouse(input.pickup_location_id);
    }
    const sku = input.sku?.trim() ? String(input.sku).trim().toUpperCase() : await generateUniqueSku();
    const existing = await InventoryProductModel.findOne({ sku });
    if (existing) throw new GraphQLError('Product SKU already exists', { extensions: { code: 'CONFLICT' } });

    const info = userInfo(user);
    const doc = await InventoryProductModel.create({
      product_name: String(input.product_name).trim(),
      sku,
      unit_cost: Number(input.unit_cost) || 0,
      last_updated_by_id: info.id,
    });
    applyInput(doc, { ...input, sku });
    if (brand) {
      // A Products admin adding to a brand's catalogue: the product is the
      // brand's (its partner manages it like their own listing) and is live
      // straight away — staff created it, so there is nothing to review.
      doc.ownership = 'BRAND';
      doc.brand_id = brand._id;
      doc.brand_name = brand.brand_name ?? '';
      doc.listing_review_status = 'APPROVED';
      doc.listing_submitted_by_id = brand.owner_user_id.toHexString();
      doc.listing_submitted_by_name = brand.brand_name ?? '';
    } else {
      doc.ownership = 'DUNCIT';
      doc.brand_id = null;
    }
    await assertProductSaveable(doc, true);
    await doc.save();
    await logActivity(doc._id, user, 'CREATE', ['*'], brand ? 'Added to the brand catalogue by a Products admin' : '');
    if (doc.inventory_count > 0) {
      await InventoryStockMovementModel.create({
        product_id: doc._id,
        user_id: info.id,
        type: 'IN',
        quantity: doc.inventory_count,
        reason: 'Initial stock',
        balance_after: doc.inventory_count,
      });
    }
    return inventoryProductToPub(doc);
  },

  async update(id: string, input: any, user: AuthUser | null) {
    validateInput(input);
    const doc = await InventoryProductModel.findById(id);
    if (!doc) throw new GraphQLError('Product not found', { extensions: { code: 'NOT_FOUND' } });

    if (input.sku !== undefined && input.sku !== null) {
      const sku = String(input.sku).trim().toUpperCase();
      if (sku && sku !== doc.sku) {
        const conflict = await InventoryProductModel.findOne({ sku, _id: { $ne: doc._id } });
        if (conflict) throw new GraphQLError('Product SKU already exists', { extensions: { code: 'CONFLICT' } });
      }
    }

    const before = doc.toObject();
    const beforeStock = {
      inventory_count: doc.inventory_count,
      reserved_count: doc.reserved_count,
      damaged_count: doc.damaged_count,
    };
    const beforeAvailable = availableOf(doc);
    applyInput(doc, input);
    // Duncit-owned products must keep a valid Duncit warehouse after any edit.
    if (doc.ownership === 'DUNCIT') await assertDuncitWarehouse(doc.pickup_location_id);
    // A ShipRocket product IS its warehouse — the rate and the shipment both
    // start at that pincode — so no product may carry the target without one.
    // Without this guard the checkout quotes it at ₹0 instead of failing loudly.
    if (doc.delivery_target === 'SHIPROCKET' && !doc.pickup_location_id) {
      throw new GraphQLError('Select the pickup address this product ships from', {
        extensions: { code: 'BAD_USER_INPUT' },
      });
    }
    await assertProductSaveable(doc, input.brand_name !== undefined);
    const info = userInfo(user);
    doc.last_updated_by_id = info.id;
    await doc.save();

    const changes = changedFields(before, doc.toObject()).filter((f) => !STOCK_FIELDS.has(f));
    if (changes.length > 0) await logActivity(doc._id, user, 'UPDATE', changes);
    await recordStockChanges(doc, beforeStock, user);
    await notifyStockCrossings(doc, beforeAvailable);

    return inventoryProductToPub(doc);
  },

  async remove(id: string, user: AuthUser | null) {
    const doc = await InventoryProductModel.findById(id);
    if (!doc) throw new GraphQLError('Product not found', { extensions: { code: 'NOT_FOUND' } });
    doc.is_active = false;
    doc.status = 'ARCHIVED';
    await doc.save();
    await logActivity(doc._id, user, 'DELETE', ['status', 'is_active']);
    return true;
  },

  async listLinkedPods(productId: string) {
    const pods = await PodModel.find(
      { 'product_requests.product_id': productId },
      { _id: 1, pod_id: 1, pod_title: 1, club_id: 1, is_active: 1 }
    )
      .sort({ updated_at: -1 })
      .limit(200);
    return pods.map((p: any) => ({
      id: String(p._id),
      pod_id: p.pod_id ?? '',
      pod_title: p.pod_title ?? '',
      club_id: p.club_id ? String(p.club_id) : '',
      is_active: !!p.is_active,
    }));
  },

  /**
   * Buyer-facing: the LIVE pods that currently stock a catalogue product, each
   * with the per-pod purchase context (doc id, price, stock, delivery threshold)
   * the cart needs. Lets the buyer add a product from the catalogue / standalone
   * product detail (which carry no pod context) — the product stays a separate
   * entity, the pod is resolved here. Price/stock come from the pod's snapshot;
   * free_delivery_above is read live from the product (snapshots predate it).
   */
  async podsForProduct(productId: string) {
    if (!Types.ObjectId.isValid(productId)) return [];
    // A paused product — or one whose brand is not live (paused, un-approved
    // or integrations pending) — is hidden from the shop, so it must not stay
    // purchasable through a stale product-detail screen either: no pod options
    // means no add-to-cart.
    const product = await InventoryProductModel.findById(productId)
      .select('free_delivery_above is_active brand_id')
      .lean();
    if (!product || (product as any).is_active === false) return [];
    if ((product as any).brand_id) {
      const brand = await EcommBrandModel.findById((product as any).brand_id)
        .select('live')
        .lean();
      if (brand && brand.live !== true) return [];
    }
    // The brand's own free-delivery minimum, when it has set one, is what checkout reads.
    const policyFields = product as { free_delivery_above?: number | null; brand_id?: unknown };
    const freeDeliveryAbove = freeDeliveryFrom(policyFields.free_delivery_above, await brandPolicyOf(policyFields.brand_id));

    const pods = await PodModel.find({
      'product_requests.product_id': productId,
      products_enabled: true,
      is_active: true,
      ...POD_VISIBLE_FILTER,
      venue_approval_status: { $ne: 'PENDING' },
      pod_date_time: { $gte: new Date() },
    })
      .sort({ pod_date_time: 1 })
      .limit(100);
    if (pods.length === 0) return [];

    const clubIds = [
      ...new Set(pods.map((p: any) => p.club_id && String(p.club_id)).filter(Boolean)),
    ];
    const clubs = clubIds.length
      ? await ClubModel.find({ _id: { $in: clubIds } }, { club_id: 1 })
      : [];
    const clubSlugById = new Map(clubs.map((c: any) => [String(c._id), c.club_id]));

    const options: {
      pod_id: string;
      pod_title: string;
      club_slug: string;
      product_name: string;
      unit_cost: number;
      available_count: number;
      free_delivery_above: number | null;
      image_url: string;
    }[] = [];
    for (const pod of pods as any[]) {
      const req = (pod.product_requests ?? []).find(
        (r: any) => String(r.product_id) === productId
      );
      if (!req) continue;
      options.push({
        pod_id: String(pod._id),
        pod_title: pod.pod_title ?? '',
        club_slug: pod.club_id ? (clubSlugById.get(String(pod.club_id)) ?? '') : '',
        product_name: req.product_name ?? '',
        unit_cost: Number(req.unit_cost ?? 0),
        available_count: Math.max(0, Number(req.quantity ?? 0) - Number(req.sold_count ?? 0)),
        free_delivery_above: freeDeliveryAbove,
        image_url: req.image_url || req.images?.[0] || '',
      });
    }
    return options;
  },

  async permanentlyDelete(id: string, user: AuthUser | null) {
    const doc = await InventoryProductModel.findById(id);
    if (!doc) throw new GraphQLError('Product not found', { extensions: { code: 'NOT_FOUND' } });
    await logActivity(doc._id, user, 'DELETE', ['*'], `Hard-deleted ${doc.sku}`);
    await InventoryProductModel.deleteOne({ _id: doc._id });
    return true;
  },

  async archive(id: string, user: AuthUser | null) {
    const doc = await InventoryProductModel.findById(id);
    if (!doc) throw new GraphQLError('Product not found', { extensions: { code: 'NOT_FOUND' } });
    doc.status = 'ARCHIVED';
    doc.is_active = false;
    await doc.save();
    await logActivity(doc._id, user, 'ARCHIVE', ['status', 'is_active']);
    return inventoryProductToPub(doc);
  },

  async restore(id: string, user: AuthUser | null) {
    const doc = await InventoryProductModel.findById(id);
    if (!doc) throw new GraphQLError('Product not found', { extensions: { code: 'NOT_FOUND' } });
    doc.status = 'ACTIVE';
    doc.is_active = true;
    await doc.save();
    await logActivity(doc._id, user, 'RESTORE', ['status', 'is_active']);
    return inventoryProductToPub(doc);
  },

  /** Staff pause/resume — the reversible is_active flip for any catalogue
   * product without touching status (archive/restore own the ARCHIVED
   * lifecycle). A paused product is hidden from the shop + pod picker. */
  async setProductActive(id: string, active: boolean, user: AuthUser | null) {
    const doc = await InventoryProductModel.findById(id);
    if (!doc) throw new GraphQLError('Product not found', { extensions: { code: 'NOT_FOUND' } });
    if (active && doc.status === 'ARCHIVED') {
      throw new GraphQLError('Restore this archived product instead of activating it', {
        extensions: { code: 'BAD_REQUEST' },
      });
    }
    const changed = doc.is_active !== active;
    doc.is_active = active;
    doc.last_updated_by_id = userInfo(user).id;
    await doc.save();
    await logActivity(
      doc._id,
      user,
      'UPDATE',
      ['is_active'],
      active ? 'Product activated' : 'Product temporarily deactivated'
    );
    if (changed) await notifyProductActiveChange(doc, active);
    return inventoryProductToPub(doc);
  },

  async duplicate(id: string, user: AuthUser | null) {
    const src = await InventoryProductModel.findById(id);
    if (!src) throw new GraphQLError('Product not found', { extensions: { code: 'NOT_FOUND' } });
    const newSku = await generateUniqueSku();
    const info = userInfo(user);
    const obj = src.toObject() as any;
    delete obj._id;
    delete obj.id;
    delete obj.created_at;
    delete obj.updated_at;
    obj.product_name = `${src.product_name} (copy)`;
    obj.sku = newSku;
    obj.status = 'DRAFT';
    obj.inventory_count = 0;
    obj.reserved_count = 0;
    obj.damaged_count = 0;
    obj.requested_count = 0;
    obj.last_updated_by_id = info.id;
    const copy = await InventoryProductModel.create(obj);
    await logActivity(copy._id, user, 'DUPLICATE', ['*'], `Duplicated from ${src.sku}`);
    return inventoryProductToPub(copy);
  },

  async recordStockMovement(
    id: string,
    input: { type: string; quantity: number; reason?: string },
    user: AuthUser | null
  ) {
    const doc = await InventoryProductModel.findById(id);
    if (!doc) throw new GraphQLError('Product not found', { extensions: { code: 'NOT_FOUND' } });
    const qty = Math.abs(Number(input.quantity) || 0);
    if (qty === 0) throw new GraphQLError('Quantity is required', { extensions: { code: 'BAD_USER_INPUT' } });
    const info = userInfo(user);
    const beforeAvailable = availableOf(doc);

    switch (input.type) {
      case 'IN':
        doc.inventory_count += qty;
        break;
      case 'OUT':
        if (doc.inventory_count < qty)
          throw new GraphQLError('Insufficient stock', { extensions: { code: 'BAD_USER_INPUT' } });
        doc.inventory_count -= qty;
        break;
      case 'RESERVE':
        doc.reserved_count += qty;
        break;
      case 'RELEASE':
        doc.reserved_count = Math.max(0, doc.reserved_count - qty);
        break;
      case 'DAMAGE':
        doc.damaged_count += qty;
        doc.inventory_count = Math.max(0, doc.inventory_count - qty);
        break;
      case 'ADJUST':
        doc.inventory_count = qty;
        break;
      default:
        throw new GraphQLError('Unknown movement type', { extensions: { code: 'BAD_USER_INPUT' } });
    }
    doc.last_updated_by_id = info.id;
    await doc.save();
    await InventoryStockMovementModel.create({
      product_id: doc._id,
      user_id: info.id,
      type: input.type,
      quantity: input.type === 'OUT' || input.type === 'RELEASE' ? -qty : qty,
      reason: input.reason ?? '',
      balance_after: doc.inventory_count,
    });
    await notifyStockCrossings(doc, beforeAvailable);
    return inventoryProductToPub(doc);
  },

  async listActivityLogs(productId: string, limit = 100) {
    const docs = await InventoryActivityLogModel.find({ product_id: productId })
      .sort({ created_at: -1 })
      .limit(Math.min(Math.max(limit, 1), 500));
    const display = await userDisplayMap(docs.map((d) => String(d.user_id ?? '')));
    return docs.map((d) => ({
      id: String(d._id),
      product_id: String(d.product_id),
      user_id: d.user_id ?? null,
      // Resolved from the account. What was stored here was the actor's EMAIL,
      // copied off the JWT and never refreshed.
      user_name: displayFrom(display, d.user_id).name,
      action: d.action,
      changed_fields: d.changed_fields ?? [],
      notes: d.notes ?? '',
      created_at: d.created_at?.toISOString?.() ?? '',
    }));
  },

  async listStockMovements(productId: string, limit = 100) {
    const docs = await InventoryStockMovementModel.find({ product_id: productId })
      .sort({ created_at: -1 })
      .limit(Math.min(Math.max(limit, 1), 500));
    const display = await userDisplayMap(docs.map((d) => String(d.user_id ?? '')));
    return docs.map((d) => ({
      id: String(d._id),
      product_id: String(d.product_id),
      user_id: d.user_id ?? null,
      user_name: displayFrom(display, d.user_id).name,
      type: d.type,
      quantity: d.quantity,
      reason: d.reason ?? '',
      balance_after: d.balance_after ?? 0,
      created_at: d.created_at?.toISOString?.() ?? '',
    }));
  },

  async analytics(productId: string, days = 30) {
    const window = Math.min(Math.max(days, 1), 180);
    const since = new Date();
    since.setHours(0, 0, 0, 0);
    since.setDate(since.getDate() - (window - 1));

    const movements = await InventoryStockMovementModel.find({
      product_id: productId,
      created_at: { $gte: since },
    }).sort({ created_at: 1 });

    const buckets = new Map<string, { in_qty: number; out_qty: number }>();
    for (let i = 0; i < window; i++) {
      const d = new Date(since);
      d.setDate(since.getDate() + i);
      buckets.set(d.toISOString().slice(0, 10), { in_qty: 0, out_qty: 0 });
    }
    for (const m of movements) {
      const key = m.created_at.toISOString().slice(0, 10);
      const slot = buckets.get(key);
      if (!slot) continue;
      if (m.quantity >= 0) slot.in_qty += m.quantity;
      else slot.out_qty += Math.abs(m.quantity);
    }
    return Array.from(buckets.entries()).map(([date, v]) => ({
      date,
      in_qty: v.in_qty,
      out_qty: v.out_qty,
      net_qty: v.in_qty - v.out_qty,
    }));
  },
};
