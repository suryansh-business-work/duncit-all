export const inventoryTypeDefs = /* GraphQL */ `
  enum InventoryStatus {
    ACTIVE
    DRAFT
    OUT_OF_STOCK
    ARCHIVED
  }
  enum InventoryVisibility {
    PUBLIC
    INTERNAL
  }
  enum ProductListingReviewStatus {
    PENDING
    APPROVED
    DENIED
  }
  enum ProductListingDeliveryTarget {
    HOST
    VENUE
    SHIPROCKET
  }
  enum ProductType {
    CONSUMABLE
    MERCHANDISE
    EQUIPMENT
  }
  enum UnitType {
    BOTTLE
    PIECE
    PACKET
    BOX
    KG
    LITRE
    METER
    OTHER
  }
  "How a unit is packed for the courier."
  enum PackageType {
    BOX
    POLYBAG
    ENVELOPE
    OTHER
  }
  enum StockMovementType {
    IN
    OUT
    RESERVE
    RELEASE
    DAMAGE
    ADJUST
  }
  enum InventoryActivityAction {
    CREATE
    UPDATE
    ARCHIVE
    RESTORE
    DUPLICATE
    DELETE
  }

  "One resolved option value on a variant, e.g. { name: 'Size', value: 'M' }."
  type VariantOptionValue {
    name: String!
    value: String!
  }

  input VariantOptionValueInput {
    name: String!
    value: String!
  }

  "A product-level option definition, e.g. { name: 'Size', values: ['S','M','L'] }."
  type ProductOption {
    name: String!
    values: [String!]!
  }

  input ProductOptionInput {
    name: String!
    values: [String!]!
  }

  type ProductVariant {
    id: ID!
    option_label: String!
    option_values: [VariantOptionValue!]!
    sku: String!
    color: String!
    size_label: String!
    description: String!
    unit_cost: Float!
    inventory_count: Int!
    images: [String!]!
    height_cm: Float!
    breadth_cm: Float!
    length_cm: Float!
    weight_kg: Float!
    "Compare-at price the pet store strikes through. 0 = none."
    mrp: Float!
    "L x B x H / 5000 of this variant's packed parcel (falls back to the product's dimensions)."
    volumetric_weight_kg: Float!
    "What a courier bills: the higher of the packed weight and the volumetric weight."
    chargeable_weight_kg: Float!
  }

  input ProductVariantInput {
    option_label: String
    option_values: [VariantOptionValueInput!]
    sku: String
    color: String
    size_label: String
    description: String
    unit_cost: Float
    inventory_count: Int
    images: [String!]
    height_cm: Float
    breadth_cm: Float
    length_cm: Float
    weight_kg: Float
    "Compare-at price; omitted keeps the saved one. Must not be below the variant's price."
    mrp: Float
  }

  "One Super/Category/Sub taxonomy row a product is sold in (a product may have several)."
  type ProductCategory {
    super_category_id: ID
    category_id: ID
    sub_category_id: ID
    super_category_name: String!
    category_name: String!
    sub_category_name: String!
  }

  input ProductCategoryInput {
    super_category_id: ID!
    category_id: ID!
    sub_category_id: ID!
    super_category_name: String
    category_name: String
    sub_category_name: String
  }

  type InventoryProduct {
    id: ID!
    product_name: String!
    sku: String!
    options: [ProductOption!]!
    variants: [ProductVariant!]!
    categories: [ProductCategory!]!
    barcode: String!
    short_description: String!
    description: String!

    category_id: ID
    brand_id: ID
    super_category_id: ID
    sub_category_id: ID
    brand_name: String!
    product_type: ProductType!
    unit_type: UnitType!

    image_url: String!
    images: [String!]!

    min_order_qty: Int!
    max_order_qty: Int!
    low_stock_alert: Int!
    notify_low_stock: Boolean!
    "Days after delivery a buyer may return this product (0 = not returnable)."
    return_window_days: Int!
    "Where the product was made; blank until stated."
    country_of_origin: String!
    "The importer's name and address, for a product made outside India."
    importer_details: String!
    "The seller's warranty or guarantee; blank until stated."
    warranty_terms: String!
    "Who pays to send a returned item back, and how much; blank until stated."
    return_shipping: String!
    inventory_count: Int!
    reserved_count: Int!
    damaged_count: Int!
    requested_count: Int!
    available_count: Int!
    """Units currently available across all live pods stocking this product (0 = out of stock in pods). Only meaningful on the Pod Shop list."""
    pod_available_count: Int!

    vendor_name: String!
    supplier_contact: String!

    unit_cost: Float!
    purchase_price: Float!
    selling_price: Float!
    tax_percent: Float!
    discount_percent: Float!

    weight_volume: String!
    expiry_date: String
    manufacturing_date: String
    batch_number: String!
    storage_instructions: String!

    status: InventoryStatus!
    visibility: InventoryVisibility!
    tags: [String!]!

    pod_available: Boolean!
    host_request_allowed: Boolean!
    delivery_available: Boolean!
    delivery_charge: Float!
    "Line subtotal (qty x unit price) at/above which this product's delivery is free. null = no offer."
    free_delivery_above: Float

    listing_review_status: ProductListingReviewStatus!
    listing_review_notes: String!
    listing_submitted_by_id: String
    listing_submitted_by_name: String!
    listing_reviewed_by_id: String
    listing_reviewed_by_name: String!
    is_duncit_delivery_partner: Boolean!
    ownership: ProductOwnership!
    size_label: String!
    height_cm: Float!
    length_cm: Float!
    breadth_cm: Float!
    weight_kg: Float!
    package_type: PackageType!
    hsn_code: String!
    is_fragile: Boolean!
    is_liquid: Boolean!
    shelf_life_days: Int
    "Compare-at price of a product without variants. 0 = none."
    mrp: Float!
    "L x B x H / 5000 of the packed parcel."
    volumetric_weight_kg: Float!
    "What a courier bills: the higher of the packed weight and the volumetric weight."
    chargeable_weight_kg: Float!
    "Packaging values still missing before this product can ship with ShipRocket (empty = ready)."
    packaging_missing: [String!]!
    color: String!
    commission_pct: Float!
    delivery_target: ProductListingDeliveryTarget!
    "Duncit warehouse (BrandPickupLocation, owner_kind DUNCIT) this product ships from. Required for Duncit-owned products."
    pickup_location_id: ID

    is_active: Boolean!

    last_updated_by_id: String
    last_updated_by_name: String!

    created_at: String!
    updated_at: String!

    "Aggregate rating for the Pod Shop catalogue card (average + count + star split)."
    review_summary: ProductReviewSummary!
  }

  type InventoryActivityLog {
    id: ID!
    product_id: ID!
    user_id: String
    user_name: String!
    action: InventoryActivityAction!
    changed_fields: [String!]!
    notes: String!
    created_at: String!
  }

  type InventoryStockMovement {
    id: ID!
    product_id: ID!
    user_id: String
    user_name: String!
    type: StockMovementType!
    quantity: Int!
    reason: String!
    balance_after: Int!
    created_at: String!
  }

  type InventoryAnalyticsPoint {
    date: String!
    in_qty: Int!
    out_qty: Int!
    net_qty: Int!
  }

  type InventoryLinkedPod {
    id: ID!
    pod_id: String!
    pod_title: String!
    club_id: String!
    is_active: Boolean!
  }

  "A pod that currently stocks a catalogue product — the per-pod purchase context (price, stock, delivery) needed to add the product to the cart when there is no pod route context (catalogue / standalone product detail)."
  type ProductPodOption {
    "The pod's document id — the value that goes on the cart line's pod_id."
    pod_id: ID!
    pod_title: String!
    club_slug: String!
    product_name: String!
    unit_cost: Float!
    available_count: Int!
    "Live product threshold: line subtotal at/above which delivery is free (null = no offer)."
    free_delivery_above: Float
    image_url: String!
  }

  type ProductAnalyticsLocation {
    location: String!
    units_sold: Int!
    orders: Int!
  }

  type ProductVariantStat {
    variant_id: String!
    variant_label: String!
    units_sold: Int!
    orders: Int!
    views: Int!
    clicks: Int!
  }

  "Brand-admin analytics for one product: orders/units/earnings (from order data) + views/clicks (tracked forward)."
  type ProductAnalytics {
    product_id: ID!
    total_views: Int!
    total_clicks: Int!
    orders: Int!
    units_sold: Int!
    gross_revenue: Float!
    "Gross minus Duncit commission — the brand's estimated net."
    total_earning: Float!
    currency_symbol: String!
    linked_pods: Int!
    locations: [ProductAnalyticsLocation!]!
    variants: [ProductVariantStat!]!
  }

  input InventoryProductInput {
    product_name: String!
    country_of_origin: String
    importer_details: String
    warranty_terms: String
    return_shipping: String
    sku: String
    barcode: String
    short_description: String
    description: String
    category_id: ID
    brand_name: String
    product_type: ProductType
    unit_type: UnitType
    image_url: String
    images: [String!]
    min_order_qty: Int
    max_order_qty: Int
    low_stock_alert: Int
    inventory_count: Int
    reserved_count: Int
    damaged_count: Int
    vendor_name: String
    supplier_contact: String
    unit_cost: Float!
    purchase_price: Float
    selling_price: Float
    tax_percent: Float
    discount_percent: Float
    weight_volume: String
    expiry_date: String
    manufacturing_date: String
    batch_number: String
    storage_instructions: String
    status: InventoryStatus
    visibility: InventoryVisibility
    tags: [String!]
    pod_available: Boolean
    host_request_allowed: Boolean
    delivery_available: Boolean
    delivery_charge: Float
    free_delivery_above: Float
    height_cm: Float
    length_cm: Float
    breadth_cm: Float
    weight_kg: Float
    "How a unit is packed for the courier (default BOX)."
    package_type: PackageType
    "HSN code for the GST invoice, 4-8 digits (pet food 2309, toys 9503)."
    hsn_code: String
    is_fragile: Boolean
    is_liquid: Boolean
    "Days a sealed unit stays good (food, medicine); null when it doesn't expire."
    shelf_life_days: Int
    "Compare-at price (MRP) of a product without variants; must not be below the price. 0 = none."
    mrp: Float
    "How this product reaches the buyer. SHIPROCKET is what makes the checkout rate the parcel live from the pickup_location_id warehouse pincode; HOST/VENUE are hand-carried and never quoted."
    delivery_target: ProductListingDeliveryTarget
    "Duncit warehouse (owner_kind DUNCIT) origin — or, with brand_id, one of that brand's approved warehouses. Required (enforced server-side)."
    pickup_location_id: ID
    is_active: Boolean
    "Products portal: add the product to this brand's catalogue (ownership BRAND, approved and live) instead of Duncit's."
    brand_id: ID
  }

  input UpdateInventoryProductInput {
    product_name: String
    country_of_origin: String
    importer_details: String
    warranty_terms: String
    return_shipping: String
    sku: String
    barcode: String
    short_description: String
    description: String
    category_id: ID
    brand_name: String
    product_type: ProductType
    unit_type: UnitType
    image_url: String
    images: [String!]
    min_order_qty: Int
    max_order_qty: Int
    low_stock_alert: Int
    inventory_count: Int
    reserved_count: Int
    damaged_count: Int
    vendor_name: String
    supplier_contact: String
    unit_cost: Float
    purchase_price: Float
    selling_price: Float
    tax_percent: Float
    discount_percent: Float
    weight_volume: String
    expiry_date: String
    manufacturing_date: String
    batch_number: String
    storage_instructions: String
    status: InventoryStatus
    visibility: InventoryVisibility
    tags: [String!]
    pod_available: Boolean
    host_request_allowed: Boolean
    delivery_available: Boolean
    delivery_charge: Float
    free_delivery_above: Float
    height_cm: Float
    length_cm: Float
    breadth_cm: Float
    weight_kg: Float
    "How a unit is packed for the courier (default BOX)."
    package_type: PackageType
    "HSN code for the GST invoice, 4-8 digits (pet food 2309, toys 9503)."
    hsn_code: String
    is_fragile: Boolean
    is_liquid: Boolean
    "Days a sealed unit stays good (food, medicine); null when it doesn't expire."
    shelf_life_days: Int
    "Compare-at price (MRP) of a product without variants; must not be below the price. 0 = none."
    mrp: Float
    "How this product reaches the buyer. SHIPROCKET is what makes the checkout rate the parcel live from the pickup_location_id warehouse pincode; HOST/VENUE are hand-carried and never quoted."
    delivery_target: ProductListingDeliveryTarget
    "Duncit warehouse (owner_kind DUNCIT) origin. Required for Duncit-owned products (enforced server-side)."
    pickup_location_id: ID
    is_active: Boolean
  }

  input StockMovementInput {
    type: StockMovementType!
    quantity: Int!
    reason: String
  }

  "Server-side table page for the shared table engine (DUNCIT TABLE CONTRACT v1)."
  type InventoryProductTablePage {
    rows: [InventoryProduct!]!
    total: Int!
    page: Int!
    page_size: Int!
  }

  input ProductListingInput {
    "Legacy delivery-partner flag. No longer collected from brands (defaults to false); kept optional for backward compatibility."
    is_duncit_delivery_partner: Boolean
    brand_id: ID!
    "Primary category triple (kept for back-compat; mirrors categories[0])."
    super_category_id: ID!
    category_id: ID!
    sub_category_id: ID!
    "Full list of Super/Category/Sub rows the product is sold in. When present, categories[0] backfills the single fields above."
    categories: [ProductCategoryInput!]
    product_name: String!
    image_url: String!
    images: [String!]
    description: String!
    size_label: String
    height_cm: Float
    length_cm: Float
    breadth_cm: Float
    weight_kg: Float
    "How a unit is packed for the courier (default BOX)."
    package_type: PackageType
    "HSN code for the GST invoice, 4-8 digits (pet food 2309, toys 9503)."
    hsn_code: String
    is_fragile: Boolean
    is_liquid: Boolean
    "Days a sealed unit stays good (food, medicine); null when it doesn't expire."
    shelf_life_days: Int
    "GST rate (%) printed on the invoice and sent to ShipRocket with each item. Default 0."
    tax_percent: Float
    "Compare-at price (MRP) of a product without variants; must not be below the price. 0 = none."
    mrp: Float
    color: String
    inventory_count: Int!
    unit_cost: Float!
    "Product-level option definitions (e.g. Size, Colour); variants are their combinations."
    options: [ProductOptionInput!]
    "Optional per-variant rows (colour/size/etc.). The flat fields above stay the product default/primary variant."
    variants: [ProductVariantInput!]
    commission_pct: Float!
    delivery_target: ProductListingDeliveryTarget!
    "Warehouse (BrandPickupLocation of the SAME brand) this product ships from."
    pickup_location_id: ID
    "Line subtotal (qty x unit price) at/above which this product's delivery is free. Omit/null = no offer."
    free_delivery_above: Float
  }

  extend type Query {
    inventoryProducts(search: String, activeOnly: Boolean, status: InventoryStatus, ownership: ProductOwnership): [InventoryProduct!]!
    "Server-side table sibling of inventoryProducts (shared table engine)."
    inventoryProductsTable(query: TableQueryInput): InventoryProductTablePage!
    "Approved products of one external brand — the e-commerce marketplace list."
    marketplaceBrandProducts(brand_doc_id: ID!): [InventoryProduct!]!
    "Server-side table sibling of marketplaceBrandProducts (shared table engine)."
    marketplaceBrandProductsTable(brand_doc_id: ID!, query: TableQueryInput): InventoryProductTablePage!
    productListingRequests(status: ProductListingReviewStatus): [InventoryProduct!]!
    "Server-side table sibling of productListingRequests (shared table engine)."
    productListingRequestsTable(query: TableQueryInput): InventoryProductTablePage!
    myProductListings(brand_id: ID): [InventoryProduct!]!
    "Server-side table sibling of myProductListings — always scoped to the caller's own listings."
    myProductListingsTable(brand_id: ID, query: TableQueryInput): InventoryProductTablePage!
    "Brand-admin analytics for one of the caller's own products."
    myProductAnalytics(product_doc_id: ID!): ProductAnalytics!
    "Approved, live products for pods and the Pod Shop. delivery_pincode (the buyer's Deliver-to PIN) hides brands whose delivery area leaves it out."
    availablePodProducts(super_category_id: ID, category_id: ID, sub_category_id: ID, delivery_pincode: String): [InventoryProduct!]!
    inventoryProduct(product_doc_id: ID!): InventoryProduct
    "Public read of a single product (any signed-in user) — powers the product-detail view on a pod's shop."
    publicInventoryProduct(product_doc_id: ID!): InventoryProduct
    inventoryActivityLogs(product_doc_id: ID!, limit: Int): [InventoryActivityLog!]!
    inventoryStockMovements(product_doc_id: ID!, limit: Int): [InventoryStockMovement!]!
    inventoryAnalytics(product_doc_id: ID!, days: Int): [InventoryAnalyticsPoint!]!
    inventoryProductLinkedPods(product_doc_id: ID!): [InventoryLinkedPod!]!
    "Pods that currently stock a catalogue product — per-pod purchase context so a buyer can add the product to the cart from the catalogue / standalone product detail (any signed-in user)."
    podsForProduct(product_doc_id: ID!): [ProductPodOption!]!
  }

  extend type Mutation {
    createInventoryProduct(input: InventoryProductInput!): InventoryProduct!
    submitProductListing(input: ProductListingInput!): InventoryProduct!
    updateMyProductListing(product_doc_id: ID!, input: ProductListingInput!): InventoryProduct!
    updateMyProductListingQuantity(product_doc_id: ID!, inventory_count: Int!): InventoryProduct!
    "Update a listing's low-stock threshold + notify toggle without re-triggering approval."
    updateMyProductSettings(product_doc_id: ID!, low_stock_alert: Int!, notify_low_stock: Boolean!, return_window_days: Int, country_of_origin: String, importer_details: String, warranty_terms: String, return_shipping: String): InventoryProduct!
    deleteMyProductListing(product_doc_id: ID!): Boolean!
    "Partner: temporarily deactivate/reactivate an OWN approved listing (reversible; hidden from the shop while paused, placed orders unaffected)."
    setMyProductListingActive(product_doc_id: ID!, active: Boolean!): InventoryProduct!
    "Record a buyer view of a product (forward-only engagement tracking)."
    recordProductView(product_doc_id: ID!): Boolean!
    "Record a buyer click on a product (optionally a specific variant)."
    recordProductClick(product_doc_id: ID!, variant_id: String): Boolean!
    reviewProductListing(
      product_doc_id: ID!
      status: ProductListingReviewStatus!
      notes: String
      commission_pct: Float
    ): InventoryProduct!
    updateInventoryProduct(product_doc_id: ID!, input: UpdateInventoryProductInput!): InventoryProduct!
    deleteInventoryProduct(product_doc_id: ID!): Boolean!
    permanentlyDeleteInventoryProduct(product_doc_id: ID!): Boolean!
    archiveInventoryProduct(product_doc_id: ID!): InventoryProduct!
    restoreInventoryProduct(product_doc_id: ID!): InventoryProduct!
    "Staff: temporarily deactivate/reactivate any catalogue product (reversible is_active flip; archive/restore own the ARCHIVED lifecycle)."
    setInventoryProductActive(product_doc_id: ID!, active: Boolean!): InventoryProduct!
    duplicateInventoryProduct(product_doc_id: ID!): InventoryProduct!
    recordInventoryStockMovement(
      product_doc_id: ID!
      input: StockMovementInput!
    ): InventoryProduct!
    generateInventorySku: String!
  }
`;
