import { PACKAGING_LIMITS } from '@modules/venues/inventory/inventory.packaging';
import type { ArgDoc, FieldDocs } from '../field-docs';

/**
 * The Pod Shop product catalogue (Products portal), Partner Brand product
 * listings (partners-app.duncit.com/ecomm-brand) and pickup addresses. Not the
 * pet store at ecomm.duncit.com, which has its own catalogue.
 */

const PRODUCT_ID = 'The product: an id from partner_brand_inventory_products_table.';
const MY_LISTING_ID = 'One of your own listings: an id from partner_brand_my_product_listings_table.';
const ADMIN_GATE = 'Products staff only (Super Admin, City Admin or Products Manager).';
const PARTNER_GATE = 'Partner Brand owners only (the Ecomm Manager role).';
const RUPEES = 'in rupees';

type Args = Record<string, string | ArgDoc>;

/** The packed-parcel values both product forms share, with the server's own bounds. */
const packaging = (prefix: string): Args => ({
  [`${prefix}height_cm`]: { text: 'Packed height in cm, box included. 0 = not entered yet.', maximum: PACKAGING_LIMITS.maxSideCm },
  [`${prefix}length_cm`]: { text: 'Packed length in cm, box included. 0 = not entered yet.', maximum: PACKAGING_LIMITS.maxSideCm },
  [`${prefix}breadth_cm`]: { text: 'Packed breadth in cm, box included. 0 = not entered yet.', maximum: PACKAGING_LIMITS.maxSideCm },
  [`${prefix}weight_kg`]: { text: 'Packed weight of one unit in kg. 0 = not entered yet.', maximum: PACKAGING_LIMITS.maxWeightKg },
  [`${prefix}mrp`]: { text: `Compare-at price ${RUPEES}, struck through on the shop. Never below the price; 0 = none.`, minimum: 0 },
});

const PACKAGE_EXTRAS: Args = {
  'input.package_type': 'How a unit is packed for the courier (BOX when left out).',
  'input.hsn_code': 'HSN code for the GST invoice: 4 to 8 digits (pet food 2309, toys 9503). Needed before the product can ship with ShipRocket.',
  'input.is_fragile': 'The parcel is fragile.',
  'input.is_liquid': 'The product is a liquid.',
  'input.shelf_life_days': {
    text: 'Days a sealed unit stays good, as a whole number. null when it does not expire.',
    minimum: 0,
    maximum: PACKAGING_LIMITS.maxShelfLifeDays,
  },
};

/** Catalogue fields shared by the staff create and update forms. */
const CATALOGUE_FIELDS: Args = {
  input: 'The product.',
  'input.barcode': 'Barcode printed on the product.',
  'input.country_of_origin': 'Where the product was made, as buyers are shown it. Use only what the person gives you.',
  'input.importer_details': "The importer's name and address, for a product made outside India. Use only what the person gives you.",
  'input.warranty_terms': 'Warranty or guarantee: period and what it covers, shown to buyers (200 characters). Use only what the person gives you.',
  'input.return_shipping': 'Who pays to send a returned item back and how much, shown to buyers of a returnable product (200 characters). Use only what the person gives you.',
  'input.short_description': 'One line shown on product cards.',
  'input.description': 'The full product description.',
  'input.category_id': 'Its category: an id from pods_category_tree.',
  'input.product_type': 'CONSUMABLE, MERCHANDISE or EQUIPMENT (CONSUMABLE when left out on create).',
  'input.unit_type': 'The unit it is counted in (PIECE when left out on create).',
  'input.image_url': 'Main image URL.',
  'input.images': 'All image URLs.',
  'input.min_order_qty': { text: 'Fewest units per order. Not above max_order_qty when both are sent.', minimum: 0 },
  'input.max_order_qty': { text: 'Most units per order.', minimum: 0 },
  'input.low_stock_alert': { text: 'Available units at or below which the low-stock alert fires.', minimum: 0 },
  'input.inventory_count': { text: 'Units in stock. A change is written to the stock history.', minimum: 0 },
  'input.reserved_count': { text: 'Units held back. A change is written to the stock history as RESERVE.', minimum: 0 },
  'input.damaged_count': { text: 'Damaged units. A change is written to the stock history as DAMAGE.', minimum: 0 },
  'input.vendor_name': 'Who supplies it.',
  'input.supplier_contact': "The supplier's contact.",
  'input.purchase_price': { text: `What Duncit paid per unit, ${RUPEES}.`, minimum: 0 },
  'input.selling_price': { text: `Selling price per unit, ${RUPEES}.`, minimum: 0 },
  'input.tax_percent': { text: 'GST rate in percent.', minimum: 0, maximum: 100 },
  'input.discount_percent': { text: 'Discount in percent.', minimum: 0, maximum: 100 },
  'input.weight_volume': 'Net weight or volume as printed, e.g. "500 g".',
  'input.expiry_date': 'Expiry date (ISO). An empty value clears it.',
  'input.manufacturing_date': 'Manufacturing date (ISO). An empty value clears it.',
  'input.batch_number': 'Batch number.',
  'input.storage_instructions': 'How to store it.',
  'input.status': 'ACTIVE, DRAFT, OUT_OF_STOCK or ARCHIVED (ACTIVE when left out on create).',
  'input.visibility': 'PUBLIC or INTERNAL (PUBLIC when left out on create).',
  'input.tags': 'Search tags.',
  'input.pod_available': 'Hosts can stock it into pods (on when left out on create).',
  'input.host_request_allowed': 'Hosts can request it (on when left out on create).',
  'input.delivery_available': 'It can be delivered (off when left out on create).',
  'input.delivery_charge': { text: `Delivery charge ${RUPEES}.`, minimum: 0 },
  'input.free_delivery_above': { text: `Line subtotal ${RUPEES} at or above which delivery is free. null = no offer.`, minimum: 0 },
  'input.delivery_target': 'HOST or VENUE (carried by hand, never quoted) or SHIPROCKET (courier, rated from the pickup address pincode; needs pickup_location_id).',
  'input.is_active': 'On sale. Off hides it from the shop and the pod product picker.',
  ...packaging('input.'),
  ...PACKAGE_EXTRAS,
};

const LISTING_ARGS: Args = {
  input: 'The whole listing.',
  'input.brand_id': 'One of your own brands: an id from partner_brand_my_ecomm_brands. The brand must be approved and active.',
  'input.super_category_id': 'Super category of the main category row: an id from pods_category_tree.',
  'input.category_id': 'Category of the main category row: an id from pods_category_tree.',
  'input.sub_category_id': 'Sub category of the main category row: an id from pods_category_tree.',
  'input.categories': 'Every Super/Category/Sub row it is sold in. When sent, the first row becomes the main one.',
  'input.categories[].super_category_id': 'Super category id from pods_category_tree.',
  'input.categories[].category_id': 'Category id from pods_category_tree.',
  'input.categories[].sub_category_id': 'Sub category id from pods_category_tree.',
  'input.categories[].super_category_name': 'Its name, as shown.',
  'input.categories[].category_name': 'Its name, as shown.',
  'input.categories[].sub_category_name': 'Its name, as shown.',
  'input.product_name': 'Product title. Cut to 200 characters.',
  'input.image_url': 'Main image: an http(s) URL. At least one image is needed across image_url and images.',
  'input.images': 'More image URLs (http or https; others are dropped).',
  'input.description': { text: 'Product description, at least 20 characters. Its start becomes the short description.', minLength: 20 },
  'input.size_label': 'Size as shown, e.g. "Large".',
  'input.color': 'Colour as shown.',
  'input.tax_percent': 'GST rate in percent, printed on the invoice. Kept between 0 and 100.',
  'input.inventory_count': { text: 'Units in stock. With variants the stock is the sum of theirs.', minimum: 1 },
  'input.unit_cost': `Price per unit ${RUPEES}, above 0. With variants the first variant's price is used.`,
  'input.commission_pct': { text: "Duncit's commission in percent of each sale. The reviewer may change it.", minimum: 5, maximum: 50 },
  'input.delivery_target': 'HOST or VENUE (carried by hand, never quoted) or SHIPROCKET (courier, rated from the pickup address pincode).',
  'input.pickup_location_id': 'Where it ships from: an address of the same brand from partner_brand_my_brand_pickup_locations, approved and enabled.',
  'input.free_delivery_above': { text: `Line subtotal ${RUPEES} at or above which delivery is free. Leave out for no offer.`, minimum: 0 },
  'input.is_duncit_delivery_partner': 'Old flag, no longer used. Leave it out.',
  'input.options': 'Option definitions, e.g. Size with S, M, L. Variants are their combinations.',
  'input.options[].name': 'Option name, e.g. Size.',
  'input.options[].values': 'Its values, e.g. S, M, L.',
  'input.variants': 'One row per combination. The first is the default; it sets the product price, size, colour, parcel and images.',
  'input.variants[].option_label': 'The label buyers see, e.g. "M / Red".',
  'input.variants[].option_values': 'The option values of this combination. No two variants may share one.',
  'input.variants[].option_values[].name': 'Option name, e.g. Size.',
  'input.variants[].option_values[].value': 'Its value, e.g. M.',
  'input.variants[].sku': 'Its SKU. Leave out to keep the current one or get a generated one.',
  'input.variants[].color': 'Colour.',
  'input.variants[].size_label': 'Size as shown.',
  'input.variants[].description': 'What differs in this variant.',
  'input.variants[].unit_cost': `Price ${RUPEES}, above 0.`,
  'input.variants[].inventory_count': { text: 'Units in stock.', minimum: 0 },
  'input.variants[].images': 'Image URLs of this variant.',
  ...packaging('input.'),
  ...packaging('input.variants[].'),
  ...PACKAGE_EXTRAS,
};

const PICKUP_ID = 'The pickup address: an id from partner_brand_brand_pickup_locations.';

export const INVENTORY_DOCS: FieldDocs = {
  'MUTATION:createInventoryProduct': {
    summary: `Adds a product to the Pod Shop catalogue. ${ADMIN_GATE} Without brand_id it is a Duncit product and ships from a Duncit pickup address; with brand_id it joins that brand's catalogue, approved and live at once, managed by the brand owner. Opening stock is written to the stock history. Logged in the product's activity log.`,
    args: {
      ...CATALOGUE_FIELDS,
      'input.product_name': 'Product name.',
      'input.sku': 'Its SKU, saved upper-case and unique. Leave out to get one generated (partner_brand_generate_inventory_sku gives one ahead).',
      'input.brand_name': 'The brand it is sold under; required for a Duncit product. With brand_id the brand record name is used.',
      'input.unit_cost': { text: `Price per unit ${RUPEES}.`, minimum: 0, maximum: 1000000 },
      'input.pickup_location_id':
        'Required. Where it ships from: for a Duncit product an enabled Duncit address, for a brand product an approved, enabled address of that brand. Ids from partner_brand_brand_pickup_locations.',
      'input.brand_id': 'Add it to this brand instead of Duncit: an id from partner_brand_marketplace_brands. The brand must be approved and active.',
    },
  },
  'MUTATION:updateInventoryProduct': {
    summary: `Edits any Pod Shop catalogue product; only the fields sent change. ${ADMIN_GATE} A Duncit product must keep an enabled Duncit pickup address, and a SHIPROCKET product needs one. Stock changes go into the stock history and can send the brand owner a low- or out-of-stock alert. Logged in the activity log.`,
    args: {
      ...CATALOGUE_FIELDS,
      product_doc_id: PRODUCT_ID,
      input: 'Only the fields to change.',
      'input.product_name': 'Product name.',
      'input.sku': 'New SKU, saved upper-case. Refused if another product has it.',
      'input.brand_name': 'The brand it is sold under. Cannot be cleared.',
      'input.unit_cost': { text: `Price per unit ${RUPEES}.`, minimum: 0, maximum: 1000000 },
      'input.pickup_location_id': 'Where it ships from: an id from partner_brand_brand_pickup_locations.',
    },
  },
  'MUTATION:submitProductListing': {
    summary: `A Partner Brand sends a new product for review. ${PARTNER_GATE} It is saved as a hidden DRAFT with a generated SKU, PENDING review, and sells only after Products staff approve it (partner_brand_review_product_listing). Text and images go through the content check first. Logged in the activity log.`,
    args: LISTING_ARGS,
  },
  'MUTATION:updateMyProductListing': {
    summary: `Replaces one of your own listings. ${PARTNER_GATE} Even an approved product goes back to PENDING review and leaves the shop and pods until approved again; to change only stock use partner_brand_update_my_product_listing_quantity. Stock changes go into the stock history and can trigger stock alerts.`,
    args: {
      ...LISTING_ARGS,
      product_doc_id: MY_LISTING_ID,
      input: 'The whole listing again. Send every field: most left out are cleared, not kept.',
    },
  },
  'MUTATION:updateMyProductListingQuantity': {
    summary: `Sets the stock of one of your own listings without a new review. ${PARTNER_GATE} It cannot go below the units already committed to pods (requested plus reserved). Written to the stock history; you are told when it runs low (if switched on) or out.`,
    args: {
      product_doc_id: MY_LISTING_ID,
      inventory_count: { text: 'The new total units in stock, a whole number.', minimum: 0 },
    },
  },
  'MUTATION:deleteMyProductListing': {
    summary: `Deletes one of your own listings that was never approved (pending or declined): it is archived and can never be switched back on. ${PARTNER_GATE} An approved, live product is refused; ask for its deletion with partner_brand_request_catalog_deletion instead.`,
    args: { product_doc_id: MY_LISTING_ID },
  },
  'MUTATION:reviewProductListing': {
    summary: `Approves or declines a Partner Brand listing. ${ADMIN_GATE} Approved puts it live and in pods; declined archives it. The partner is told in-app, by email and on WhatsApp, a decline with your notes. Only partner listings can be reviewed.`,
    args: {
      product_doc_id: 'The listing: an id from partner_brand_product_listing_requests_table.',
      status: 'APPROVED or DENIED. PENDING is refused.',
      notes: 'Why, shown to the partner (the reason on a decline). Cut to 1000 characters.',
      commission_pct: { text: "Change Duncit's commission percent; leave out to keep the partner's.", minimum: 5, maximum: 50 },
    },
  },
  'MUTATION:deleteInventoryProduct': {
    summary: `Takes a product off sale: it is set to ARCHIVED and inactive, not erased, and partner_brand_restore_inventory_product brings it back. ${ADMIN_GATE} Logged as a delete in the activity log.`,
    args: { product_doc_id: PRODUCT_ID },
  },
  'MUTATION:permanentlyDeleteInventoryProduct': {
    summary: `Erases a product for good. It cannot be undone, and nothing checks for orders or pods that still name it; prefer partner_brand_archive_inventory_product. ${ADMIN_GATE} The activity log keeps a line with its SKU.`,
    args: { product_doc_id: PRODUCT_ID },
  },
  'MUTATION:archiveInventoryProduct': {
    summary: `Archives a product: ARCHIVED and inactive, hidden from the shop and the pod picker. Reversible with partner_brand_restore_inventory_product. ${ADMIN_GATE} Logged in the activity log.`,
    args: { product_doc_id: PRODUCT_ID },
  },
  'MUTATION:restoreInventoryProduct': {
    summary: `Brings an archived or deleted product back: ACTIVE and active again. ${ADMIN_GATE} Logged in the activity log.`,
    args: { product_doc_id: PRODUCT_ID },
  },
  'MUTATION:duplicateInventoryProduct': {
    summary: `Copies a product as a DRAFT named "<name> (copy)" with a new SKU and zero stock; every other value is copied. ${ADMIN_GATE} Logged in the activity log of the copy.`,
    args: { product_doc_id: PRODUCT_ID },
  },
  'MUTATION:recordInventoryStockMovement': {
    summary: `Records a stock change on a product and writes it to the stock history. ${ADMIN_GATE} IN adds stock, OUT removes it (refused beyond stock), RESERVE and RELEASE move reserved units, DAMAGE moves units from stock to damaged, ADJUST sets stock to the quantity. The brand owner may get a low- or out-of-stock alert.`,
    args: {
      product_doc_id: PRODUCT_ID,
      input: 'The movement.',
      'input.type': 'IN, OUT, RESERVE, RELEASE, DAMAGE or ADJUST.',
      'input.quantity': 'How many units, not 0. The sign is ignored. For ADJUST it is the new stock.',
      'input.reason': 'Why, kept in the stock history.',
    },
  },
  'MUTATION:generateInventorySku': {
    summary: `Gives an unused 8-character SKU to put on a new product. Nothing is saved. ${ADMIN_GATE}`,
  },
  'MUTATION:saveBrandPickupLocation': {
    summary: `Adds or edits a pickup address (a warehouse products ship from). ${ADMIN_GATE} A DUNCIT address is created on the ShipRocket account first and saved as it holds it; one ShipRocket already holds cannot be edited. A BRAND address is saved approved. is_default makes it the owner's primary one.`,
    args: {
      id: 'Leave out to add one; to edit, an id from partner_brand_brand_pickup_locations.',
      input: 'The address.',
      'input.owner_kind': 'DUNCIT for a Duncit warehouse, BRAND for a partner brand one.',
      'input.brand_id': 'For BRAND: the brand, an id from partner_brand_marketplace_brands.',
      'input.nickname': 'Name of the address, as ShipRocket knows it. Unique.',
      'input.contact_name': 'Who hands parcels over.',
      'input.phone': 'Their phone number.',
      'input.email': 'Their email.',
      'input.address_line1': 'Address line 1.',
      'input.address_line2': 'Address line 2.',
      'input.city': 'City.',
      'input.state': 'State.',
      'input.pincode': 'PIN code; the courier rates parcels from it.',
      'input.country': 'Country (India when left out).',
      'input.is_default': "Make it the owner's primary pickup address.",
    },
  },
  'MUTATION:deleteBrandPickupLocation': {
    summary: `Deletes a pickup address for good. ${ADMIN_GATE} Refused while any product, in the Pod Shop or the pet store, ships from it; the error names them. A brand that had it as primary is left with none.`,
    args: { id: PICKUP_ID },
  },
  'MUTATION:setDefaultBrandPickupLocation': {
    summary: `Makes a pickup address the primary one of its owner (Duncit, or its brand); the previous primary stops being one. ${ADMIN_GATE} A disabled address is refused.`,
    args: { id: PICKUP_ID },
  },
  'MUTATION:setDefaultMyBrandPickupLocation': {
    summary: `Makes one of your own brand's pickup addresses its primary one; the previous primary stops being one. Only the brand's owner. A disabled address is refused.`,
    args: {
      brand_doc_id: 'One of your own brands: an id from partner_brand_my_ecomm_brands.',
      id: 'The address: an id from partner_brand_my_brand_pickup_locations for that brand.',
    },
  },
};
