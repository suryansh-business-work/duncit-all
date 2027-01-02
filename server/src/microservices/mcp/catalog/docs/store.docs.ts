import { CART_SETTINGS_BOUNDS } from '@modules/commerce/productCart/productCartSettings.model';
import type { ArgDoc, FieldDocs } from '../field-docs';

/** The pet store (ecomm.duncit.com) console's writes and a shopper's own: catalogue, orders, returns, subscriptions. */

/** Every store console write checks this role first. */
const OPS = 'Store console (ECOMM_STORE_MANAGER or SUPER_ADMIN).';

/** What an update through one of the catalogue's save tools does to a field it is not sent. */
const FULL_SAVE =
  'On an update send every field you want kept: a text field left out is cleared, is_active turns back on, and a blank slug is made again from the name, which changes the page address.';

const ORDER_ID = 'The order: an id from ecomm_store_store_orders_table (not the order number).';
const RETURN_ID = 'The return: an id from ecomm_store_store_returns_table.';
const TICKET_ID = 'The ticket: an id from ecomm_store_store_support_tickets_table.';
const SUB_ID_OWN = "One of the signed-in person's own subscriptions: an id from ecomm_store_store_my_subscriptions.";
const SLUG = 'The URL key. Blank makes one from the name; it must be unique.';
const ACTIVE = 'Shown on the store unless false.';
const SEO_TITLE = 'Search-engine title; blank leaves the page default.';
const SEO_DESCRIPTION = 'Search-engine description.';
const REORDER_IDS = 'Every id in the new order: the first gets position 0. An id left out keeps its old position.';
const CART_TOKEN =
  "A guest cart's token. Ignored for a signed-in person (always the case here): their own account's cart is used.";

/** One storefront address input under `prefix`. */
const addressArgs = (prefix: string, what: string): Record<string, string> => ({
  [prefix]: what,
  [`${prefix}.name`]: 'Who receives the parcel.',
  [`${prefix}.phone`]: 'Their 10-digit mobile number; other characters are dropped.',
  [`${prefix}.email`]: 'Their email, optional.',
  [`${prefix}.line1`]: 'House and street. The courier refuses a street that is only a city or country.',
  [`${prefix}.line2`]: 'Area or locality, optional.',
  [`${prefix}.landmark`]: 'A landmark, optional.',
  [`${prefix}.city`]: 'City.',
  [`${prefix}.state`]: 'State.',
  [`${prefix}.pincode`]: 'The 6-digit pincode. It must be one the store delivers to.',
  [`${prefix}.country`]: 'Country; default India.',
});

const CONTACT: Record<string, string> = {
  'input.contact': 'Who the order is for: they get the confirmation and every update.',
  'input.contact.name': 'Their name.',
  'input.contact.email': 'Their email address.',
  'input.contact.phone_extension': 'The country code, e.g. +91.',
  'input.contact.phone_number': 'Their 10-digit mobile number.',
};

const PET_TYPE_INPUT: Record<string, string> = {
  input: 'The pet type.',
  'input.name': 'Its name, e.g. Dogs. Up to 60 characters.',
  'input.slug': SLUG,
  'input.icon_url': 'The small icon of its menu entry (https).',
  'input.image_url': 'The picture of its tile and page (https).',
  'input.description': 'A short description for its page. Up to 500 characters.',
  'input.is_active': ACTIVE,
  'input.category_ids': 'Category ids from ecomm_store_store_admin_categories. When sent, exactly these are filed under the pet and every other is taken off it.',
};

const CATEGORY_INPUT: Record<string, string> = {
  input: 'The category (an aisle).',
  'input.name': 'Its name. Up to 80 characters.',
  'input.slug': SLUG,
  'input.parent_id': 'The category it sits inside (from ecomm_store_store_admin_categories); left out it is a top-level category.',
  'input.image_url': 'Its tile picture (https).',
  'input.banner_url': 'The banner across the top of its page (https).',
  'input.description': 'A description for its page. Up to 2000 characters.',
  'input.pet_type_ids': 'The pet types it is filed under (ids from ecomm_store_store_admin_pet_types); left out it is under none.',
  'input.is_active': ACTIVE,
  'input.show_in_menu': 'Listed in the store menu unless false.',
  'input.seo_title': SEO_TITLE,
  'input.seo_description': SEO_DESCRIPTION,
};

const FACET_INPUT: Record<string, string> = {
  input: 'The filter shoppers narrow a list by, e.g. Life stage.',
  'input.name': 'Its name. Up to 60 characters.',
  'input.slug': SLUG,
  'input.options': 'Its choices; at least one when source is OPTIONS, ignored otherwise. A repeated slug is dropped. The list sent replaces the old one.',
  'input.source': 'OPTIONS: the choices sent here. BREEDS: every breed listed under Breeds. VARIANTS: the colours or sizes the products come in, where the slug names which (colour, size). Leave it out to keep what the filter has.',
  'input.blank_suits_all': 'true: a product with nothing chosen for this filter suits every choice, e.g. a food for all breeds. Leave it out to keep what the filter has.',
  'input.pet_type_ids': 'The pets it is a filter for; an empty list is every pet. Leave it out to keep what the filter has.',
  'input.pet_type_ids[]': 'A pet type id from ecomm_store_store_admin_pet_types.',
  'input.options[].label': 'The choice as shoppers read it, e.g. Puppy.',
  'input.options[].slug': 'Its URL key; blank makes one from the label.',
  'input.is_active': ACTIVE,
};

const COLLECTION_INPUT: Record<string, string | ArgDoc> = {
  input: 'The collection: a curated product list with its own page.',
  'input.name': 'Its name. Up to 100 characters.',
  'input.slug': SLUG,
  'input.description': 'A description for its page. Up to 2000 characters.',
  'input.image_url': 'Its tile picture (https).',
  'input.banner_url': 'The banner of its page (https).',
  'input.mode': 'MANUAL lists product_ids; SMART lists every product on sale that matches rules.',
  'input.product_ids': 'MANUAL: product ids from ecomm_store_store_admin_products_table, in order. At most 500 are kept; left out the list is emptied.',
  'input.rules': 'SMART: what a product must match. Every rule sent must hold; an empty list or 0 does not narrow.',
  'input.rules.pet_type_ids': 'Filed under one of these pet types.',
  'input.rules.category_ids': 'Filed in one of these categories.',
  'input.rules.brand_ids': 'Carries one of these brands (ids from ecomm_store_store_admin_brands).',
  'input.rules.tags': 'Carries one of these tags. At most 30 are kept.',
  'input.rules.min_discount_pct': 'At least this percent off its MRP; above 100 counts as 100.',
  'input.rules.max_price': 'Priced at most this many rupees; 0 means no ceiling.',
  'input.rules.featured_only': 'Only products marked featured.',
  'input.rules.in_stock_only': 'Only products in stock.',
  'input.is_active': ACTIVE,
  'input.seo_title': SEO_TITLE,
  'input.seo_description': SEO_DESCRIPTION,
};

const BANNER_INPUT: Record<string, string> = {
  input: 'The whole strip or page banner of the pet store. Not a marketing-website banner: those are the website_* tools.',
  'input.kind': 'STRIP for a line above the header of every page, PAGE for a banner on the pages it names. It cannot change later.',
  'input.name': 'Its name in the console; a shopper never sees it. Up to 80 characters.',
  'input.is_active': 'Whether it is live. Left out, it is saved switched off.',
  'input.dismissible': 'Whether a shopper may close it; default true.',
  'input.theme': 'INK (black), RED, SAND or LIGHT; default INK.',
  'input.text': 'A strip\'s words. Required for a STRIP, up to 160 characters.',
  'input.icon': 'NONE, GIFT, OFFER, DELIVERY, MEGAPHONE, STAR, PAW or INFO.',
  'input.link': 'Where it opens: a store path (/deals, see ecomm_store_store_admin_link_targets) or an https address.',
  'input.link_label': 'The link or button text, up to 40 characters. Required when a PLAIN page banner has a link.',
  'input.terms_link': 'A strip\'s terms page. Give it together with terms_label.',
  'input.terms_label': 'The words on the terms link, up to 40 characters.',
  'input.animation': 'How a strip moves: NONE, MARQUEE (with a pause button) or PULSE.',
  'input.marquee_speed': 'SLOW, NORMAL or FAST.',
  'input.marquee_direction': 'LEFT or RIGHT.',
  'input.pages': 'The pages a PAGE banner shows on; empty is every page. At most 30.',
  'input.pages[]': 'A store path (/deals), or one ending in * for every page under it (/p/*).',
  'input.position': 'TOP or BOTTOM of the page.',
  'input.style': 'PLAIN (heading, text and button) or IMAGE (a picture).',
  'input.heading': 'A PLAIN banner\'s heading, up to 120 characters. Required for PLAIN.',
  'input.body': 'A PLAIN banner\'s text, up to 400 characters.',
  'input.image_url': 'An IMAGE banner\'s picture (https). Required for IMAGE.',
  'input.mobile_image_url': 'Its picture on a phone; blank uses image_url.',
  'input.dark_image_url': 'Its picture in the dark look; blank keeps image_url.',
  'input.dark_mobile_image_url': 'Its phone picture in the dark look; blank uses dark_image_url.',
  'input.image_alt': 'What the picture shows and says, for shoppers who cannot see it. Required for IMAGE.',
  'input.starts_at': 'When it starts showing, as an ISO instant; left out it shows at once.',
  'input.ends_at': 'When it stops showing, as an ISO instant; left out it has no end.',
};

const BLOG_INPUT: Record<string, string> = {
  input: "The whole post on the pet store's own blog (ecomm.duncit.com/blog). Not a marketing-website post: those are the website_* tools.",
  'input.title': 'Its title. Up to 120 characters.',
  'input.slug': SLUG,
  'input.topic': 'What it is about, as a chip: Food, Grooming, Walks. Up to 40 characters.',
  'input.excerpt': 'One or two lines for the card. Up to 240 characters.',
  'input.content_html': 'The post as HTML. Up to 100000 characters.',
  'input.image_url': 'The cover picture (https).',
  'input.dark_image_url': 'The cover in the dark look; blank keeps image_url.',
  'input.image_alt': 'What the cover shows, for readers who cannot see it.',
  'input.is_active': ACTIVE,
  'input.published_at': 'The date on the post, as an ISO instant; a later one keeps it hidden until then. Left out, it is now.',
  'input.seo_title': SEO_TITLE,
  'input.seo_description': SEO_DESCRIPTION,
};

const COMBO_INPUT: Record<string, string> = {
  input: 'The whole combo: products sold together for less. The saving comes off any cart holding the full set, with no code.',
  'input.name': 'Its name, e.g. Puppy starter. Up to 100 characters.',
  'input.slug': SLUG,
  'input.description': 'A line about the set. Up to 400 characters.',
  'input.image_url': "A picture of the set (https). Blank shows the products' own photos.",
  'input.offer_type': 'PERCENT takes offer_value percent off the set; FIXED_PRICE sells the whole set for offer_value rupees.',
  'input.offer_value': 'The percent (1 to 90), or the price in rupees. A fixed price must be below what the products cost one by one.',
  'input.allow_coupon': 'Let coupons come off the products in the set too. Off unless true: ask the user before turning it on, because two discounts then add up.',
  'input.items': 'One to six products, at least two units in all.',
  'input.items[].product_id': 'A product id from ecomm_store_store_admin_products_table.',
  'input.items[].variant_id': 'The size or colour in the set, from the product; required when it has any.',
  'input.items[].qty': 'How many of it, 1 to 10; left out it is 1.',
  'input.starts_at': 'When it starts (ISO 8601); left out it starts now.',
  'input.ends_at': 'When it ends (ISO 8601); left out it runs until switched off.',
  'input.is_active': ACTIVE,
};

const BREED_INPUT: Record<string, string> = {
  input: "A breed on the store's breed page. Votes come only from shoppers and cannot be sent.",
  'input.name': 'The breed, e.g. Labrador. Up to 60 characters, and only once on the list.',
  'input.pet': 'DOG or CAT.',
  'input.image_url': 'A photo of the breed (https), shown in a circle: a square one with the face in the middle works best.',
  'input.is_active': ACTIVE,
};

const POPUP_INPUT: Record<string, string> = {
  input: 'The whole first-order popup. The discount it promises is read from the coupon, so it is not sent here.',
  'input.enabled': 'On shows it to every visitor. Ask the user first.',
  'input.coupon_code': 'A store coupon code from ecomm_store_store_coupons_table; it must work today for the popup to be on.',
  'input.delay_seconds': 'How long someone is on the store before it shows, 20 to 600.',
  'input.body': 'A line under the title. Up to 160 characters.',
  'input.gift_label': 'What comes with the code, e.g. Winter care guide. Up to 80 characters.',
  'input.gift_url': 'The https file the gift opens.',
  'input.whatsapp_text': 'The words beside the WhatsApp box. They are kept with every yes; the box always starts empty.',
  'input.email_text': 'The words beside the email box, kept the same way.',
};

const SECTION_INPUT: Record<string, string> = {
  input: 'The section: one band of the home or deals page.',
  'input.kind': 'What it shows. FLASH_SALE needs ends_at; PRODUCT_FEATURE spotlights the first of product_ids with its facts as items; PET_PODS lists the upcoming pods of the clubs in the settings (pet_pod_clubs), or the latest past ones when none is coming up; FAQS lists questions, each item\'s title the question and its subtitle the answer; PRODUCT_TABS shows new arrivals and bestsellers in two tabs; TRUST_BAND lists its items as reasons to shop here, between a cat and a dog; VIDEO plays the first item\'s video_url beside its title, subtitle and button, with image_url as the poster; BLOG shows the latest posts of the store\'s blog; REVIEWS shows real 4 and 5 star reviews; COMBOS shows the live combos; BREEDS shows breeds to tap; PACK_VALUE charts what a kilo costs in each pack size of the first of product_ids (sizes named like 400 g or 3 kg); a PROMO_BANNERS item linking to a product (/p/its-slug) fills a blank picture, title and subtitle with that product\'s photo, name and price.',
  'input.title': 'Its heading. Up to 120 characters.',
  'input.subtitle': 'The line under the heading. Up to 240 characters.',
  'input.items': 'The tiles or slides of a slider, banner or USP strip, in order. At most 24 are kept; the list sent replaces the old one.',
  'input.items[].eyebrow': 'The small line above the tile title. Longer than 40 characters is cut.',
  'input.items[].title': 'The tile title.',
  'input.items[].subtitle': 'The tile text.',
  'input.items[].image_url': 'The tile picture (https).',
  'input.items[].mobile_image_url': 'The picture on a phone; blank uses image_url.',
  'input.items[].dark_image_url': 'The picture for the store\'s dark look (https); blank keeps image_url. A picture with a transparent background can be given to both.',
  'input.items[].dark_mobile_image_url': 'The phone picture for the dark look; blank uses dark_image_url.',
  'input.items[].video_url': 'A VIDEO\'s film: an https link to an mp4 or webm file, or a YouTube address.',
  'input.items[].cta_label': 'The button text.',
  'input.items[].link': 'Where it opens: a store path (/deals, see ecomm_store_store_admin_link_targets) or an https address. Anything else is refused.',
  'input.collection_id': 'The collection a COLLECTION_CAROUSEL or a COLLECTION slider shows (from ecomm_store_store_admin_collections).',
  'input.category_ids': 'The categories a CATEGORY_GRID, CATEGORY_ICONS or CATEGORY slider shows. CATEGORY_ICONS draws its items instead when it has any.',
  'input.product_limit': 'How many products a slider shows: 1 to 48, default 12. Outside that range it is brought inside.',
  'input.product_ids': 'The picked products, in order: all of a MANUAL slider, the first one of a PRODUCT_FEATURE.',
  'input.product_source': 'Where a PRODUCT_SLIDER takes its products from; default COLLECTION.',
  'input.is_active': ACTIVE,
  'input.starts_at': 'When it starts showing, as an ISO instant; left out it shows at once.',
  'input.ends_at': 'When it stops showing, as an ISO instant. A FLASH_SALE counts down to it.',
};

const BRAND_INPUT: Record<string, string> = {
  input: 'The brand.',
  'input.name': 'Its name. Up to 80 characters. A new name is copied onto every product of the brand.',
  'input.slug': SLUG,
  'input.logo_url': 'Its logo (https).',
  'input.tagline': 'A one-line tagline. Up to 160 characters.',
  'input.description': 'A description for its page. Up to 2000 characters.',
  'input.is_active': ACTIVE,
};

const PAGE_INPUT: Record<string, string> = {
  input: "The page: a policy, a guide or an about page of the store's own.",
  'input.title': 'Its title. Up to 120 characters.',
  'input.slug': SLUG,
  'input.content_html': 'The page body as HTML. Up to 100000 characters.',
  'input.show_in_footer': 'Linked from the store footer unless false.',
  'input.is_active': ACTIVE,
  'input.seo_title': SEO_TITLE,
  'input.seo_description': SEO_DESCRIPTION,
};

const LINK_LIST = (prefix: string, where: string): Record<string, string> => ({
  [prefix]: `The ${where} links, in order; the list sent replaces the old one. At most 12 are kept, and one without a label or a valid link is dropped.`,
  [`${prefix}[].label`]: 'The link text. Longer than 40 characters is cut.',
});

const SETTINGS_INPUT: Record<string, string | ArgDoc> = {
  input: 'Only what is sent changes; a field left out keeps its saved value.',
  'input.store_enabled': 'false closes the store: nobody can place an order and autoship stops booking.',
  'input.store_name': 'The store name on every page and email. Up to 80 characters.',
  'input.tagline': 'The line under the name. Up to 160 characters.',
  'input.logo_url': 'The store logo (https).',
  'input.favicon_url': 'The browser-tab icon (https).',
  'input.ga_measurement_id':
    "The store's Google Analytics 4 measurement ID (G-…), the same tag as Analytics > Google Analytics > ECOMM. An empty string switches the tag off.",
  'input.meta_pixel_id': "The Meta Pixel ID (digits) the store's pages load once a visitor allows marketing cookies. An empty string removes it.",
  'input.support_email': 'The email shoppers write to.',
  'input.support_phone': 'The phone shoppers call.',
  'input.whatsapp_number': 'The WhatsApp number shoppers message.',
  'input.announcement_enabled': 'Show the announcement bar.',
  'input.announcement_text': 'The announcement bar text. Up to 200 characters.',
  'input.announcement_link': 'Where the bar opens: a store path or a web address.',
  'input.guest_checkout_enabled': 'Let shoppers check out without signing in.',
  'input.cod_enabled': 'Offer Cash on Delivery.',
  'input.cod_fee': { text: 'Rupees added to a Cash-on-Delivery order. At most 10000.', maximum: 10000 },
  'input.cod_min_order': 'Cash on Delivery only from this order value in rupees; 0 means no floor.',
  'input.cod_max_order': 'Cash on Delivery only up to this order value in rupees; 0 means no ceiling.',
  'input.cod_requires_otp': 'Ask a Cash-on-Delivery buyer to verify their phone with a one-time code.',
  'input.cod_blocked_pincodes': 'Pincodes never offered Cash on Delivery. The list sent replaces the old one; anything not 6 digits is dropped.',
  'input.prepaid_discount_pct': { text: 'Percent off an order paid online. At most 50.', maximum: 50 },
  'input.min_order_value': 'The smallest order value in rupees that can be placed; 0 means none.',
  'input.free_shipping_above': 'Shipping is free from this order value in rupees; 0 means never free.',
  'input.flat_shipping_fee': 'Rupees charged for shipping when the courier cannot quote a price.',
  'input.max_qty_per_line': { text: 'The most units of one product in one order: 1 to 999. A product can set a lower cap.', minimum: 1, maximum: 999 },
  'input.returns_enabled': 'Let buyers ask to return delivered goods.',
  'input.return_window_days': { text: 'Days after delivery a return can be asked for: at most 365. A product can set its own.', maximum: 365 },
  'input.return_reasons': 'The reasons a buyer picks from when returning. At most 30; the list sent replaces the old one.',
  'input.cancel_reasons': 'The reasons a buyer picks from when cancelling. At most 30; the list sent replaces the old one.',
  'input.restock_on_cancel': 'Put the units of a cancelled order back in stock.',
  'input.autoship_enabled': 'Offer Autoship subscriptions and run the ones that exist.',
  'input.autoship_discount_pct': { text: 'Percent off every Autoship delivery. At most 50.', maximum: 50 },
  'input.seo_title': 'The home page search-engine title.',
  'input.seo_description': 'The home page search-engine description.',
  'input.og_image_url': 'The picture shown when a store link is shared (https).',
  'input.shipping_policy_html': 'The shipping policy page, as HTML.',
  'input.returns_policy_html': 'The returns policy page, as HTML.',
  'input.terms_html': 'The terms page, as HTML.',
  'input.about_html': 'The about page, as HTML.',
  'input.social_links': 'The social profile links of the footer; the list sent replaces the old one. At most 12; one without a label or an http(s) url is dropped.',
  'input.social_links[].label': 'The network, e.g. Instagram.',
  'input.social_links[].url': 'The profile address (http or https).',
  'input.payment_badges': 'The payment logos of the footer; the list sent replaces the old one. At most 12; one without a label or an https image is dropped.',
  'input.payment_badges[].label': 'What it is, e.g. UPI. Longer than 40 characters is cut.',
  'input.payment_badges[].image_url': 'The logo (https).',
  'input.home_greeting': 'The greeting at the top of the phone home page; blank shows none. Up to 80 characters.',
  ...LINK_LIST('input.nav_links', 'header menu'),
  ...LINK_LIST('input.footer_links', 'footer'),
  'input.pet_pod_clubs':
    "The clubs whose upcoming pods the store lists as pet pods, by slug (from ecomm_store_store_admin_pod_clubs). At most 24; the list sent replaces the old one, an empty one lists none.",
  'input.occasions':
    'The festive windows, replacing every saved one (as ecomm_store_store_save_occasions does). At most 24 are kept; each needs a name and an end after its start.',
  'input.occasions[].label': 'Its name, e.g. Diwali.',
  'input.occasions[].greeting': 'The greeting shown while it is on. Longer than 80 characters is cut.',
  'input.occasions[].starts_at': 'When it starts, as an ISO instant.',
  'input.occasions[].ends_at': 'When it ends, as an ISO instant; after starts_at.',
  'input.occasions[].logo_url': 'The logo while it is on; blank keeps the store logo.',
  'input.occasions[].favicon_url': 'The tab icon while it is on; blank keeps the store one.',
  'input.occasions[].background_url': 'A page background picture while it is on.',
  'input.occasions[].is_active': 'Used unless false.',
};

export const STORE_ADMIN_DOCS: FieldDocs = {
  /* --- settings ------------------------------------------------------- */
  'MUTATION:storeSaveSettings': {
    summary: `${OPS} Change the pet store's settings: open or closed, payments and Cash on Delivery, shipping and order limits, returns, Autoship, policies, links and festive windows. Takes effect on the live store at once.`,
    args: SETTINGS_INPUT,
  },

  /* --- catalogue shape ------------------------------------------------ */
  'MUTATION:storeSavePetType': {
    summary: `${OPS} Create (no id) or update a pet type the store is filed by, e.g. Dogs. ${FULL_SAVE}`,
    args: { id: 'The pet type to update, from ecomm_store_store_admin_pet_types; leave it out to create one.', ...PET_TYPE_INPUT },
  },
  'MUTATION:storeDeletePetType': {
    summary: `${OPS} Delete a pet type for good. Refused while any product is filed under it; switch it off (is_active false) instead.`,
    args: { id: 'The pet type, from ecomm_store_store_admin_pet_types.' },
  },
  'MUTATION:storeReorderPetTypes': {
    summary: `${OPS} Set the order pet types appear in on the store.`,
    args: { ids: REORDER_IDS, 'ids[]': 'A pet type id from ecomm_store_store_admin_pet_types.' },
  },
  'MUTATION:storeSaveCategory': {
    summary: `${OPS} Create (no id) or update a store category (an aisle), its parent, pet types and menu entry. ${FULL_SAVE} A left-out parent_id or pet_type_ids is cleared too.`,
    args: { id: 'The category to update, from ecomm_store_store_admin_categories; leave it out to create one.', ...CATEGORY_INPUT },
  },
  'MUTATION:storeDeleteCategory': {
    summary: `${OPS} Delete a category for good. Refused while it has sub-categories or any product is filed in it; switch it off instead.`,
    args: { id: 'The category, from ecomm_store_store_admin_categories.' },
  },
  'MUTATION:storeReorderCategories': {
    summary: `${OPS} Set the order categories appear in.`,
    args: { ids: REORDER_IDS, 'ids[]': 'A category id from ecomm_store_store_admin_categories.' },
  },
  'MUTATION:storeSaveFacet': {
    summary: `${OPS} Create (no id) or update a filter shoppers narrow product lists by, with its options. ${FULL_SAVE}`,
    args: { id: 'The filter to update, from ecomm_store_store_admin_facets; leave it out to create one.', ...FACET_INPUT },
  },
  'MUTATION:storeDeleteFacet': {
    summary: `${OPS} Delete a filter for good, and remove its values from every product. Cannot be undone.`,
    args: { id: 'The filter, from ecomm_store_store_admin_facets.' },
  },
  'MUTATION:storeReorderFacets': {
    summary: `${OPS} Set the order filters appear in.`,
    args: { ids: REORDER_IDS, 'ids[]': 'A filter id from ecomm_store_store_admin_facets.' },
  },
  'MUTATION:storeSaveCollection': {
    summary: `${OPS} Create (no id) or update a collection: hand-picked products (MANUAL) or every product matching rules (SMART), with its own page. ${FULL_SAVE} Left-out product_ids or rules are emptied too.`,
    args: { id: 'The collection to update, from ecomm_store_store_admin_collections; leave it out to create one.', ...COLLECTION_INPUT },
  },
  'MUTATION:storeDeleteCollection': {
    summary: `${OPS} Delete a collection for good; home sections that showed it are left without one.`,
    args: { id: 'The collection, from ecomm_store_store_admin_collections.' },
  },
  'MUTATION:storeReorderCollections': {
    summary: `${OPS} Set the order collections appear in.`,
    args: { ids: REORDER_IDS, 'ids[]': 'A collection id from ecomm_store_store_admin_collections.' },
  },
  'MUTATION:storeSaveSection': {
    summary: `${OPS} Create (no id) or update a section of the store's home, deals or about page: a hero slider, a product slider, a flash sale, banners and the like. Live at once while active and inside its dates. On an update a field left out is cleared, except page.`,
    args: {
      id: 'The section to update, from ecomm_store_store_admin_sections; leave it out to create one.',
      ...SECTION_INPUT,
    },
  },
  'MUTATION:storeDeleteSection': {
    summary: `${OPS} Delete a page section for good.`,
    args: { id: 'The section, from ecomm_store_store_admin_sections.' },
  },
  'MUTATION:storeReorderSections': {
    summary: `${OPS} Set the order of a page's sections, top first.`,
    args: { ids: REORDER_IDS, 'ids[]': 'A section id from ecomm_store_store_admin_sections.' },
  },
  'MUTATION:storeSaveBrand': {
    summary: `${OPS} Create (no id) or update a store brand. A renamed brand's new name is copied onto all its products. ${FULL_SAVE}`,
    args: { id: 'The brand to update, from ecomm_store_store_admin_brands; leave it out to create one.', ...BRAND_INPUT },
  },
  'MUTATION:storeDeleteBrand': {
    summary: `${OPS} Delete a brand for good and take it out of every collection rule. Refused while any product carries it; switch it off instead.`,
    args: { id: 'The brand, from ecomm_store_store_admin_brands.' },
  },
  'MUTATION:storeReorderBrands': {
    summary: `${OPS} Set the order brands appear in.`,
    args: { ids: REORDER_IDS, 'ids[]': 'A brand id from ecomm_store_store_admin_brands.' },
  },
  'MUTATION:storeSaveBanner': {
    summary: `${OPS} Create (no id) or update one of the pet store's own strips or page banners. Live at once while active and inside its dates. ${FULL_SAVE}`,
    args: { id: 'The banner to update, from ecomm_store_store_admin_banners; leave it out to create one.', ...BANNER_INPUT },
  },
  'MUTATION:storeDeleteBanner': {
    summary: `${OPS} Delete a strip or page banner of the pet store for good; switch it off to keep it.`,
    args: { id: 'The banner, from ecomm_store_store_admin_banners.' },
  },
  'MUTATION:storeReorderBanners': {
    summary: `${OPS} Set the order of the store's strips, or of its page banners, first on top.`,
    args: { ids: REORDER_IDS, 'ids[]': 'A banner id from ecomm_store_store_admin_banners.' },
  },
  'MUTATION:storeSaveCombo': {
    summary: `${OPS} Create (no id) or update a combo offer. A live one changes what shoppers pay at once. ${FULL_SAVE}`,
    args: { id: 'The combo to update, from ecomm_store_store_admin_combos; leave it out to create one.', ...COMBO_INPUT },
  },
  'MUTATION:storeDeleteCombo': {
    summary: `${OPS} Delete a combo for good; switch it off to keep it.`,
    args: { id: 'The combo, from ecomm_store_store_admin_combos.' },
  },
  'MUTATION:storeReorderCombos': {
    summary: `${OPS} Set the order the combos appear in.`,
    args: { ids: REORDER_IDS, 'ids[]': 'A combo id from ecomm_store_store_admin_combos.' },
  },
  'MUTATION:storeSaveBreed': {
    summary: `${OPS} Create (no id) or update a breed on the breed page; its votes stay.`,
    args: { id: 'The breed to update, from ecomm_store_store_admin_breeds; leave it out to create one.', ...BREED_INPUT },
  },
  'MUTATION:storeDeleteBreed': {
    summary: `${OPS} Delete a breed and every vote for it, for good; switch it off to keep them.`,
    args: { id: 'The breed, from ecomm_store_store_admin_breeds.' },
  },
  'MUTATION:storeDismissNamedBreed': {
    summary: `${OPS} Drop a name shoppers typed under Other that is no breed. To accept one, save it with ecomm_store_store_save_breed: everyone who typed it then has a vote.`,
    args: { name: 'The name, from ecomm_store_store_admin_named_breeds.', pet: 'DOG or CAT, as listed there.' },
  },
  'MUTATION:storeReorderBreeds': {
    summary: `${OPS} Set the order the breeds appear in.`,
    args: { ids: REORDER_IDS, 'ids[]': 'A breed id from ecomm_store_store_admin_breeds.' },
  },
  'MUTATION:storeSaveOfferPopup': { summary: `${OPS} Save the first-order popup: its code, its timing and its words.`, args: POPUP_INPUT },
  'MUTATION:storeDeleteOfferContact': {
    summary: `${OPS} Forget someone who asked for the popup's code, for good: their name, contact and what they agreed to.`,
    args: { id: 'The contact, from ecomm_store_store_offer_contacts_table.' },
  },
  'QUERY:storeOfferContactsTable': {
    summary: `${OPS} The people who asked for the popup's code. Write only to a person whose agreed_at for that channel is set.`,
    args: { agreed: 'WHATSAPP or EMAIL lists only the people who said yes to that channel.' },
  },
  'QUERY:storeNewsletterSubscribersTable': {
    summary: `${OPS} The people who signed up for the newsletter on the pet store. A row with unsubscribed_at has left: do not write to them.`,
  },
  'MUTATION:storeAddComboToCart': {
    summary: 'Put one full set of a combo in the cart: all of its products, or none when one is sold out.',
    args: { cart_token: CART_TOKEN, combo_id: 'The combo, from ecomm_store_store_combos.' },
  },
  'MUTATION:storeRemoveComboFromCart': {
    summary: 'Take one set of a combo out of the cart. A product of a set leaves only this way; extra units of it stay.',
    args: { cart_token: CART_TOKEN, combo_id: "The combo, from the cart's sets." },
  },
  'MUTATION:storeNameBreed': {
    summary: 'Say the signed-in person has a breed that is not on the list; one that is on it is voted for instead. Only for what they said themselves.',
    args: { name: 'The breed as they call it. Up to 60 characters.', pet: 'DOG or CAT.' },
  },
  'MUTATION:storeVoteBreed': {
    summary: 'Say the signed-in person has a breed, or take it back. Repeating it changes nothing. Only for what the person said themselves.',
    args: { cart_token: CART_TOKEN, breed_id: 'The breed, from ecomm_store_store_breeds.', voted: 'True to say they have one, false to take it back.' },
  },
  'MUTATION:storeClaimOffer': {
    summary: "Ask for the first-order popup's code. The code is given either way: set a box to true only when the person said yes to that channel themselves.",
    args: {
      input: 'Who is asking.',
      'input.name': 'Their name.',
      'input.contact': 'Their 10-digit mobile number or their email address.',
      'input.whatsapp_ok': 'Whether they themselves agreed to offers on WhatsApp. Never assume it.',
      'input.email_ok': 'Whether they themselves agreed to offers by email. Never assume it.',
    },
  },
  'MUTATION:storeSaveBlogPost': {
    summary: `${OPS} Create (no id) or update a post on the pet store's own blog. ${FULL_SAVE}`,
    args: { id: 'The post to update, from ecomm_store_store_admin_blog_posts; leave it out to create one.', ...BLOG_INPUT },
  },
  'MUTATION:storeDeleteBlogPost': {
    summary: `${OPS} Delete a post of the pet store's blog for good; switch it off to keep it.`,
    args: { id: 'The post, from ecomm_store_store_admin_blog_posts.' },
  },
  'MUTATION:storeReorderBlogPosts': {
    summary: `${OPS} Set the order the store's blog posts appear in.`,
    args: { ids: REORDER_IDS, 'ids[]': 'A post id from ecomm_store_store_admin_blog_posts.' },
  },
  'MUTATION:storeSavePage': {
    summary: `${OPS} Create (no id) or update one of the store's own pages (a policy, guide or about page). ${FULL_SAVE}`,
    args: { id: 'The page to update, from ecomm_store_store_admin_pages; leave it out to create one.', ...PAGE_INPUT },
  },
  'MUTATION:storeDeletePage': {
    summary: `${OPS} Delete one of the store's own pages for good; its address stops working.`,
    args: { id: 'The page, from ecomm_store_store_admin_pages.' },
  },
  'MUTATION:storeReorderPages': {
    summary: `${OPS} Set the order the store's own pages appear in.`,
    args: { ids: REORDER_IDS, 'ids[]': 'A page id from ecomm_store_store_admin_pages.' },
  },

  /* --- orders --------------------------------------------------------- */
  'MUTATION:storeUpdateOrderStatus': {
    summary: `${OPS} Move a pet-store order forward by hand (it never goes back, and a final state stays final). The buyer is emailed and WhatsApped. DELIVERED on a Cash-on-Delivery order records the cash as collected; RTO_DELIVERED cancels it, restocks and records the refund of a prepaid order. Cancelling is ecomm_store_store_admin_cancel_order.`,
    args: {
      id: ORDER_ID,
      status: 'The new status; it must come after the current one. CANCELLED is refused.',
      note: "Saved on the order's tracking history.",
    },
  },
  'MUTATION:storeAddOrderNote': {
    summary: `${OPS} Add an internal note to a pet-store order, signed with your name. The buyer is not told.`,
    args: { id: ORDER_ID, text: 'The note. Longer than 2000 characters is cut.' },
  },
  'MUTATION:storeAdminCancelOrder': {
    summary: `${OPS} Cancel a pet-store order that has not left with the courier yet; cannot be undone. A booked shipment is cancelled with ShipRocket first. Stock goes back if restock_on_cancel is on, coins spent come back to the buyer's wallet, and the buyer is emailed and WhatsApped. A prepaid order's money is refunded as refund_mode says; a Cash-on-Delivery order has nothing to refund.`,
    args: {
      id: ORDER_ID,
      reason: 'Why, as the buyer reads it. Longer than 500 characters is cut.',
      refund_mode: 'ORIGINAL records a refund to the original payment, which Finance pays out. COINS credits it at once as Duncit Coins; a guest order is refunded ORIGINAL whatever is chosen.',
    },
  },
  'MUTATION:storeMarkCodCollected': {
    summary: `${OPS} Record that the cash of a Cash-on-Delivery order was collected. Once every live order of that checkout is collected, its payment counts as paid. Doing it twice changes nothing.`,
    args: { id: `${ORDER_ID} It must be a Cash-on-Delivery order.` },
  },
  'MUTATION:storeCreateShipment': {
    summary: `${OPS} Book (or resume booking) a pet-store order's shipment with ShipRocket on the recommended courier: the ShipRocket order, the AWB and the pickup. The courier charge comes out of the ShipRocket wallet. It does not fail on a courier error: the reason is saved on the order (status FAILED) to fix and book again.`,
    args: { id: `${ORDER_ID} It must ship by courier.` },
  },
  'MUTATION:storeRefreshTracking': {
    summary: `${OPS} Pull a booked order's latest tracking from ShipRocket and save it. A status that moved acts as ecomm_store_store_update_order_status would: the buyer is told, and delivery or a return to origin is settled.`,
    args: { id: ORDER_ID },
  },
  'MUTATION:storeAnswerNdr': {
    summary: `${OPS} Answer a failed delivery (status NDR) on ShipRocket: try delivering again, or send the parcel back to the warehouse.`,
    args: {
      id: `${ORDER_ID} It must be in NDR with an AWB.`,
      action: 'REATTEMPT asks the courier to try again; RETURN sends it back to origin.',
      comments: 'A note to the courier, e.g. a better time or a landmark. Longer than 300 characters is cut.',
    },
  },

  /* --- returns -------------------------------------------------------- */
  'MUTATION:storeUpdateReturn': {
    summary: `${OPS} Move a pet-store return on: approve or reject a request, mark it received, refund it, close it. APPROVED books the reverse pickup with ShipRocket. REFUNDED moves money and cannot be undone: as coins at once, or recorded for Finance to pay back to the original payment, never more than the order took. The buyer is emailed at every step.`,
    args: {
      id: RETURN_ID,
      input: 'The step to take.',
      'input.status': "The new status; it must be one of the return's next_statuses.",
      'input.note': 'Shown to the buyer in the update email. Longer than 1000 characters is cut.',
      'input.refund_amount': 'Change the rupees to refund (the estimate is the goods less their share of discounts). Needed above 0 before REFUNDED.',
      'input.refund_mode': 'ORIGINAL (Finance pays it back to the payment) or COINS (at once; signed-in buyers only).',
      'input.restock': 'With RECEIVED: put the units back in stock (only once per return).',
    },
  },
  'MUTATION:storeBookReturnPickup': {
    summary: `${OPS} Book (or retry) the ShipRocket reverse pickup of an approved pet-store return, after an earlier attempt failed. The charge comes out of the ShipRocket wallet.`,
    args: { id: `${RETURN_ID} It must be APPROVED or PICKUP_SCHEDULED.` },
  },
  'MUTATION:storeRestockReturn': {
    summary: `${OPS} Put a received pet-store return's units back in stock. Only once: a return already restocked is left as it is.`,
    args: { id: `${RETURN_ID} It must be RECEIVED, REFUNDED or CLOSED.` },
  },

  /* --- support tickets ------------------------------------------------ */
  'MUTATION:storeCreateSupportTicket': {
    summary:
      "Raise a pet-store support ticket. The store's own team answers it in the ecomm portal, never Duncit's Support console, and the shopper is emailed the ticket number.",
    args: {
      input: 'The ticket.',
      'input.name': 'Who is asking.',
      'input.email': 'Where the answer is emailed.',
      'input.phone': 'Their phone number, optional.',
      'input.subject': 'One line on what it is about. Longer than 160 characters is cut.',
      'input.category': 'What kind of question: PAYMENT, BOOKING (an order or a delivery), GENERAL or OTHER. Default GENERAL.',
      'input.message': 'What happened. Up to 5000 characters.',
      'input.order_no': "The order number, when it is about one. The person's own order also shows the ticket on its page.",
      'input.access_key': "A guest order's access key; not needed for the person's own orders.",
    },
  },
  'MUTATION:storeReplySupportTicket': {
    summary:
      "Reply, as the shopper, to one of the signed-in person's own pet-store tickets. It goes back to OPEN for the store's team; a CLOSED ticket refuses it. To answer a shopper as the team use ecomm_store_store_answer_support_ticket.",
    args: {
      id: "One of the person's own tickets: an id from ecomm_store_store_my_support_tickets.",
      message: 'The reply. Up to 5000 characters.',
      access_key: "A guest order's access key; not needed for the person's own tickets.",
    },
  },
  'MUTATION:storeAnswerSupportTicket': {
    summary: `${OPS} Answer a pet-store ticket as the team. The shopper is emailed the reply as written, and an OPEN ticket becomes PENDING. A CLOSED ticket must be reopened first.`,
    args: { id: TICKET_ID, message: 'The reply, as the shopper reads it. Up to 5000 characters.' },
  },
  'MUTATION:storeSetSupportTicketStatus': {
    summary: `${OPS} Move a pet-store ticket to another status. The shopper is emailed once, when it is first RESOLVED or CLOSED.`,
    args: { id: TICKET_ID, status: "OPEN (waits on the team), PENDING (waits on the shopper), RESOLVED (a shopper's reply reopens it) or CLOSED (no more replies)." },
  },

  /* --- carts, reviews, coupons, pincodes, subscriptions --------------- */
  'MUTATION:storeRemindCart': {
    summary: `${OPS} Email one shopper a reminder of the items waiting in their pet-store cart (a marketing email), and note when it was sent.`,
    args: { id: 'The cart: an id from ecomm_store_store_carts_table. It must have items and an email address.' },
  },
  'MUTATION:storeDeleteReview': {
    summary: `${OPS} Delete a product review for good, with its rating.`,
    args: { id: 'The review: an id from ecomm_store_store_reviews_table.' },
  },
  'MUTATION:storeSetReviewStatus': {
    summary: `${OPS} Approve, reject or hold a product review. Only APPROVED ones show on the store and count in the rating.`,
    args: { id: 'The review: an id from ecomm_store_store_reviews_table.', status: 'APPROVED shows it, REJECTED hides it, PENDING puts it back in the queue.' },
  },
  'MUTATION:storeSaveFeedback': {
    summary: `${OPS} Add (no id) a review of the pet store that a real customer sent elsewhere, or correct one added before. Copy the customer's own words: never write or invent a review. One a shopper wrote on the store cannot be edited.`,
    args: {
      id: 'The review to correct, from ecomm_store_store_admin_feedback; leave it out to add one.',
      input: 'The whole review.',
      'input.name': 'Who said it, as they want to be shown. Up to 60 characters.',
      'input.rating': 'Their stars, 1 to 5.',
      'input.comment': 'Their words. Up to 1000 characters.',
      'input.source': 'Where they said it. SAMPLE is text for trying the design: the production store never shows it. STORE is refused.',
    },
  },
  'MUTATION:storeSetFeedbackStatus': {
    summary: `${OPS} Approve, reject or hold a review of the pet store. Only APPROVED ones show.`,
    args: { id: 'The review: an id from ecomm_store_store_admin_feedback.', status: 'APPROVED shows it, REJECTED hides it, PENDING puts it back in the queue.' },
  },
  'MUTATION:storeDeleteFeedback': {
    summary: `${OPS} Delete a review of the pet store for good; REJECTED only hides it.`,
    args: { id: 'The review: an id from ecomm_store_store_admin_feedback.' },
  },
  'MUTATION:storeReplyReview': {
    summary: `${OPS} Post the store's public reply under a product review, replacing any earlier reply.`,
    args: { id: 'The review: an id from ecomm_store_store_reviews_table.', reply: 'The reply. Longer than 1000 characters is cut.' },
  },
  'MUTATION:storeDeleteCoupon': {
    summary: `${OPS} Delete a pet-store coupon for good; its code stops working at checkout. Only STORE coupons.`,
    args: { id: 'The coupon: an id from ecomm_store_store_coupons_table.' },
  },
  'MUTATION:storeDeleteServiceablePincode': {
    summary: `${OPS} Delete a pincode from the store's delivery list. While the list has any pincode, only the active ones listed are delivered to.`,
    args: { id: 'The pincode row: an id from ecomm_store_store_serviceable_pincodes_table.' },
  },
  'MUTATION:storeAdminSetSubscriptionStatus': {
    summary: `${OPS} Pause, resume or cancel a shopper's Autoship subscription. ACTIVE clears its failures and, when overdue, makes the next delivery due now, so a COD_AUTO one books a Cash-on-Delivery order on the next run.`,
    args: {
      id: 'The subscription: an id from ecomm_store_store_subscriptions_table.',
      status: 'ACTIVE runs it again, PAUSED stops deliveries, CANCELLED ends it.',
    },
  },

  /* --- the signed-in person's own shopping ---------------------------- */
  'MUTATION:storeAddToCart': {
    summary: "Add a product to the signed-in person's own pet-store cart (adds to the quantity already there). Refused when it is out of stock or the cart has 50 lines.",
    args: {
      cart_token: CART_TOKEN,
      product_id: 'A product on sale.',
      variant_id: 'Its variant, when it has variants.',
      qty: 'How many to add; less than 1 adds 1.',
    },
  },
  'MUTATION:storeClearCart': {
    summary: "Empty the signed-in person's own pet-store cart and remove its coupon.",
    args: { cart_token: CART_TOKEN },
  },
  'MUTATION:storeSubscribeStockAlert': {
    summary: 'Ask for an email when an out-of-stock pet-store product (or variant) is back. Asking again for the same product and email resets the alert.',
    args: {
      product_id: 'The product.',
      variant_id: 'Its variant, when it has variants.',
      email: 'Who is emailed. Use the address the person gave.',
    },
  },
  'MUTATION:storePlaceOrder': {
    summary:
      "Place a pet-store order from the signed-in person's own cart. It spends real money: redeem_coins spends that person's own Duncit Coins, COD books a cash order the courier collects, and ONLINE opens a Razorpay payment the buyer must finish in the store (until then it stays PENDING_PAYMENT; a zero total is paid at once). Tell the person the total, the coins and the payment method, and run it only on their yes.",
    args: {
      input: 'The checkout.',
      'input.cart_token': CART_TOKEN,
      'input.payment_method': 'ONLINE (Razorpay) or COD.',
      'input.coupon_code': "A store coupon code; left out, the cart's own coupon is used. An invalid code is refused.",
      'input.redeem_coins': "Duncit Coins to spend from the signed-in person's own wallet.",
      ...CONTACT,
      ...addressArgs('input.shipping_address', 'Where it is delivered.'),
      'input.billing_same_as_shipping': 'false bills billing_address instead of the shipping address.',
      ...addressArgs('input.billing_address', 'The billing address, with billing_same_as_shipping false.'),
      'input.gstin': 'A GSTIN for a business invoice, optional.',
      'input.cod_challenge_id': 'A verified phone challenge, needed for COD when the store asks for one.',
      'input.checkout_url': 'The store page the checkout came from, optional.',
      'input.autoship_id': "One of the person's own subscriptions (ecomm_store_store_my_subscriptions): the order earns the Autoship discount.",
    },
  },
  'MUTATION:storeCancelOrder': {
    summary:
      "Cancel a pet-store order the signed-in person placed, before it leaves with the courier; cannot be undone. Stock and coins go back, a prepaid order is refunded to the original payment through Finance, and the buyer is emailed and WhatsApped.",
    args: {
      order_no: "The order number, from ecomm_store_store_my_orders.",
      reason: 'Why. Longer than 500 characters is cut.',
      access_key: "A guest order's access key; not needed for the person's own orders.",
    },
  },
  'MUTATION:storeRequestReturn': {
    summary:
      "Ask to return goods of a delivered pet-store order the signed-in person placed, inside its return window. The store reviews it in its console; the buyer is emailed the return number and the refund estimate.",
    args: {
      input: 'The return.',
      'input.order_no': 'The order number, from ecomm_store_store_my_orders.',
      'input.access_key': "A guest order's access key; not needed for the person's own orders.",
      'input.items': 'What goes back; at least one line, each no more than is still returnable.',
      'input.items[].product_id': 'A product on the order.',
      'input.items[].variant_id': 'Its variant, as on the order.',
      'input.items[].qty': 'How many; 0 leaves the line out.',
      'input.reason': 'Why, ideally one of the store return_reasons. Longer than 200 characters is cut.',
      'input.comments': 'More detail. Longer than 2000 characters is cut.',
      'input.images': 'Photo links (http or https). At most 6 are kept.',
    },
  },
  'MUTATION:storeCreateSubscription': {
    summary:
      "Start an Autoship subscription for the signed-in person: one product every few weeks. COD_AUTO books and charges a Cash-on-Delivery order on its own every cycle, starting with the next run; REMIND only emails. Tell the person the product, quantity, how often and the mode, and run it only on their yes.",
    args: {
      input: 'The subscription.',
      'input.product_id': 'A product on sale.',
      'input.variant_id': 'Its variant, when it has variants.',
      'input.qty': "How many each time: at least 1, at most the product's per-order cap.",
      'input.frequency_weeks': 'Every how many weeks; one of the store autoship_frequencies (1 to 26 when none are set).',
      'input.mode': 'COD_AUTO books the orders itself; REMIND emails a reminder to order.',
      ...CONTACT,
      'input.contact': 'Who the deliveries are for.',
      ...addressArgs('input.shipping_address', 'Where every delivery goes.'),
      'input.cod_challenge_id': 'A verified phone challenge, needed for COD_AUTO when the store asks for one.',
    },
  },
  'MUTATION:storeUpdateSubscription': {
    summary: "Change one of the signed-in person's own Autoship subscriptions. Only what is sent changes; a cancelled one cannot be changed.",
    args: {
      id: SUB_ID_OWN,
      input: 'The changes.',
      'input.qty': { text: 'How many each time: 1 to 99.', minimum: 1, maximum: 99 },
      'input.frequency_weeks': 'Every how many weeks; one of the store autoship_frequencies.',
      'input.mode': 'COD_AUTO books and charges Cash-on-Delivery orders on its own; REMIND only emails.',
      ...addressArgs('input.shipping_address', 'A new delivery address.'),
      'input.cod_challenge_id': 'A verified phone challenge, needed to switch to COD_AUTO when the store asks for one.',
    },
  },
  'MUTATION:storePauseSubscription': {
    summary: "Pause or resume one of the signed-in person's own Autoship subscriptions. Resuming an overdue one makes its next delivery due now.",
    args: { id: SUB_ID_OWN, paused: 'true pauses, false resumes.' },
  },
  'MUTATION:storeCancelSubscription': {
    summary: "Cancel one of the signed-in person's own Autoship subscriptions; no more deliveries. The person cannot restart it.",
    args: { id: SUB_ID_OWN },
  },

  /* --- pod-shop returns (partner brands) ------------------------------ */
  'MUTATION:rejectPodShopReturn': {
    summary:
      "Reject a pod-shop return that is still REQUESTED; the buyer is told why. For the Products team (SUPER_ADMIN, PRODUCTS_MANAGER, FINANCE_MANAGER) or a brand owner, only on their own brand's returns.",
    args: {
      id: 'The return: an id from partner_brand_pod_shop_returns_table.',
      note: 'Why, as the buyer reads it. Required.',
    },
  },
  'MUTATION:retryPodShopReturnPickup': {
    summary:
      "Retry the ShipRocket reverse pickup of an approved pod-shop return, on the brand's own ShipRocket account, after it was refused (wallet, address, packaging). Products team, or the brand's owner.",
    args: { id: 'The return: an id from partner_brand_pod_shop_returns_table. It must be APPROVED.' },
  },
  'MUTATION:retryPodShopReturnRefund': {
    summary:
      "Send a pod-shop return's failed Razorpay refund again, to the buyer's original payment. Real money: it refuses while an attempt from the last 15 minutes may still be in flight, and does nothing once the refund went through. Products team, or the brand's owner.",
    args: { id: 'The return: an id from partner_brand_pod_shop_returns_table.' },
  },

  /* --- pod-shop cart settings ----------------------------------------- */
  'MUTATION:updateProductCartSettings': {
    summary:
      'Products › Cart Settings: the pod-shop cart nudge on mWeb and the app, and the cart reminder email. Only what is sent changes. For SUPER_ADMIN, PRODUCTS_MANAGER and TECH_MANAGER.',
    args: {
      input: 'The settings to change.',
      'input.nudge_enabled': "Show the bottom 'your cart is calling' nudge.",
      'input.nudge_delay_minutes': {
        text: 'Minutes after the app opens, and after each nudge hides, before the next one.',
        minimum: CART_SETTINGS_BOUNDS.nudge_delay_minutes.min,
        maximum: CART_SETTINGS_BOUNDS.nudge_delay_minutes.max,
      },
      'input.nudge_auto_hide_seconds': {
        text: 'Seconds a nudge stays on screen.',
        minimum: CART_SETTINGS_BOUNDS.nudge_auto_hide_seconds.min,
        maximum: CART_SETTINGS_BOUNDS.nudge_auto_hide_seconds.max,
      },
      'input.email_enabled': 'Send the cart reminder email.',
      'input.email_first_delay_hours': {
        text: 'Hours after the cart last changed before the first reminder email.',
        minimum: CART_SETTINGS_BOUNDS.email_first_delay_hours.min,
        maximum: CART_SETTINGS_BOUNDS.email_first_delay_hours.max,
      },
      'input.email_repeat_hours': {
        text: 'Hours between reminder emails for the same unchanged cart.',
        minimum: CART_SETTINGS_BOUNDS.email_repeat_hours.min,
        maximum: CART_SETTINGS_BOUNDS.email_repeat_hours.max,
      },
      'input.email_max_count': {
        text: 'The most reminder emails one unchanged cart gets.',
        minimum: CART_SETTINGS_BOUNDS.email_max_count.min,
        maximum: CART_SETTINGS_BOUNDS.email_max_count.max,
      },
    },
  },
};
