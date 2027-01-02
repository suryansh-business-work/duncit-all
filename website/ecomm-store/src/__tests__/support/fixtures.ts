import type { StoreBanner } from '../../graphql/banners';
import type { StoreBlogCard } from '../../graphql/blog';
import type { StoreBreed } from '../../graphql/breeds';
import type { StoreCombo } from '../../graphql/combo-fields';
import type { StoreCart, StoreCartLine, StoreCheckoutQuote } from '../../graphql/cart';
import type { StoreHomeSection, StoreHomeSectionKind, StoreProductCard, StoreSearchPage, StoreSectionItem } from '../../graphql/catalog';
import type { StoreOrder } from '../../graphql/orders';
import type { StorePetPod } from '../../graphql/pods';
import type { StoreProduct, StoreVariant } from '../../graphql/product';
import type { StoreCategoryNode } from '../../graphql/settings';

/** What the store's server answers, one builder per shape; a test names only what it is about. */

/** The type name the cache normalises by; it is on the wire but not in the store's own interfaces. */
const typed = (name: string) => ({ __typename: name });

export const PET = { id: 'pet-dogs', name: 'Dogs', slug: 'dogs', icon_url: '', image_url: 'https://img.test/dogs.jpg', description: '', __typename: 'StorePetType' };

export const aisle = (id: string, name: string, children: StoreCategoryNode[] = []): StoreCategoryNode => ({ id, name, slug: id, image_url: '', pet_type_ids: [PET.id], show_in_menu: true, children, ...typed('StoreCategoryNode') });

export const NAVIGATION = { pet_types: [PET], categories: [aisle('dog-food', 'Dog food'), aisle('dog-gear', 'Dog accessories')], collections: [], pages: [], pet_menus: [], __typename: 'StoreNavigation' };

export const SETTINGS = {
  store_enabled: true,
  store_name: 'Duncit Pet Store',
  tagline: 'Happy tails. Happier days.',
  logo_url: 'https://img.test/logo.svg',
  favicon_url: '',
  support_email: '',
  support_phone: '',
  whatsapp_number: '',
  announcement_enabled: true,
  announcement_text: 'Free delivery on orders above ₹499',
  announcement_link: '',
  guest_checkout_enabled: true,
  cod_enabled: true,
  cod_fee: 0,
  cod_requires_otp: false,
  prepaid_discount_pct: 0,
  min_order_value: 0,
  free_shipping_above: 499,
  flat_shipping_fee: 79,
  terms_hash: 'terms-1',
  checkout_policies: [] as { slug: string; title: string }[],
  max_qty_per_line: 10,
  returns_enabled: true,
  return_window_days: 7,
  return_reasons: [],
  cancel_reasons: [],
  seo_title: '',
  seo_description: '',
  shipping_policy_html: '',
  returns_policy_html: '',
  terms_html: '',
  about_html: '',
  social_links: [] as { label: string; url: string }[],
  payment_badges: [] as { label: string; image_url: string }[],
  home_greeting: '',
  nav_links: [] as { label: string; link: string }[],
  footer_links: [] as { label: string; link: string }[],
  currency_symbol: '₹',
  autoship_enabled: false,
  autoship_discount_pct: 0,
  autoship_frequencies: [] as number[],
  autoship_reminder_days: 3,
  serviceable_pincodes_enabled: false,
  dummy_mode: false,
  active_occasion: null as unknown,
  __typename: 'StorePublicSettings',
};

export const card = (id: string, over: Partial<StoreProductCard> = {}): StoreProductCard => ({
    id,
    slug: id,
    title: `Product ${id}`,
    brand_id: 'brand-duncit',
    brand_name: 'Duncit',
    image_url: `https://img.test/${id}.jpg`,
    hover_image_url: '',
    price: 499,
    mrp: 749,
    discount_pct: 33,
    lowest_price_30d: 749,
    has_variants: false,
    lead_variant_id: '',
    in_stock: true,
    low_stock: false,
    is_bestseller: false,
    rating: 0,
    rating_count: 0,
    short_description: '',
    offer_text: '',
    options: [],
    ...typed('StoreProductCard'),
    ...over,
  });

export const cards = (count: number, prefix = 'item'): StoreProductCard[] => Array.from({ length: count }, (_, i) => card(`${prefix}-${i + 1}`));

export const sectionItem = (id: string, over: Partial<StoreSectionItem> = {}): StoreSectionItem => ({ id, eyebrow: '', title: '', subtitle: '', image_url: '', mobile_image_url: '', dark_image_url: '', dark_mobile_image_url: '', video_url: '', cta_label: '', link: '', ...typed('StoreSectionItem'), ...over });

export const section = (kind: StoreHomeSectionKind, over: Partial<StoreHomeSection> = {}): StoreHomeSection => ({
    id: `section-${kind}`,
    kind,
    title: '',
    subtitle: '',
    items: [],
    collection: null,
    products: [],
    categories: [],
    pet_types: [],
    brands: [],
    discount_tiers: [],
    ends_at: null,
    tabs: [],
    posts: [],
    reviews: [],
    combos: [],
    breeds: [],
    ...typed('StoreHomeSection'),
    ...over,
  });

export const petPod = (id: string, over: Partial<StorePetPod> = {}): StorePetPod => ({
  id,
  title: `Pod ${id}`,
  description: 'Bring your dog.',
  image_url: `https://img.test/${id}.jpg`,
  starts_at: '2027-01-09T10:30:00.000Z',
  ends_at: '2027-01-09T11:30:00.000Z',
  ended: false,
  place: 'High Tails Pet Cafe, Lucknow',
  price: 746,
  sold_out: false,
  perks: ['Water bowls'],
  club_slug: 'pawfect',
  pod_slug: id,
  ...typed('StorePetPod'),
  ...over,
});

export const searchPage = (items: StoreProductCard[], over: Partial<StoreSearchPage> = {}): StoreSearchPage => ({
    items,
    total: items.length,
    page: 1,
    page_size: 24,
    sort: 'RELEVANCE',
    price_min: 69,
    price_max: 1299,
    on_sale_count: 3,
    brands: [],
    facets: [],
    pet_types: [],
    ...typed('StoreSearchPage'),
    ...over,
  });

export const cartLine = (id: string, over: Partial<StoreCartLine> = {}): StoreCartLine => ({
  ...typed('StoreCartLine'),
  product_id: id,
  variant_id: '',
  variant_label: '',
  name: `Product ${id}`,
  slug: id,
  image_url: `https://img.test/${id}.jpg`,
  brand_name: 'Duncit',
  quantity: 1,
  requested_qty: 1,
  unit_price: 499,
  mrp: 749,
  discount_pct: 33,
  line_total: 499,
  available: 40,
  max_qty: 10,
  set_quantity: 0,
  cod_available: true,
  issue: null,
  ...over,
});

export const cartOf = (lines: StoreCartLine[], over: Partial<StoreCart> = {}): StoreCart => {
  const itemsTotal = lines.reduce((sum, line) => sum + line.line_total, 0);
  return {
    id: 'cart-1',
    lines,
    sets: [],
    item_count: lines.reduce((sum, line) => sum + line.quantity, 0),
    items_total: itemsTotal,
    mrp_total: itemsTotal,
    savings: 0,
    coupon_code: '',
    coupon_discount: 0,
    coupon_error: null,
    combo_discount: 0,
    combos: [],
    free_shipping_above: 499,
    amount_to_free_shipping: Math.max(0, 499 - itemsTotal),
    min_order_value: 0,
    has_issues: false,
    ...typed('StoreCart'),
    ...over,
  };
};

export const quoteOf = (cart: StoreCart, over: Partial<StoreCheckoutQuote> = {}): StoreCheckoutQuote => ({
  ...typed('StoreCheckoutQuote'),
  lines: cart.lines,
  items_total: cart.items_total,
  mrp_total: cart.mrp_total,
  savings: cart.savings,
  coupon_code: '',
  coupon_discount: 0,
  coupon_error: null,
  combo_discount: 0,
  combos: [],
  prepaid_discount: 0,
  shipping_total: 0,
  shipping_quoted: true,
  serviceable: true,
  etd: '',
  cod_fee: 0,
  coins_redeemed: 0,
  autoship_discount: 0,
  discount_total: 0,
  gst_amount: 0,
  round_off: 0,
  total: cart.items_total,
  currency_symbol: '₹',
  cod_available: true,
  cod_block: null,
  below_minimum: false,
  has_issues: false,
  ...over,
});

export const variant = (label: string, over: Partial<StoreVariant> = {}): StoreVariant => ({
    id: `variant-${label}`,
    label,
    option_values: [{ name: 'Size', value: label, ...typed('StoreOptionValue') }],
    sku: label,
    price: 275,
    mrp: 290,
    discount_pct: 5,
    lowest_price_30d: 290,
    sale_ends_at: null,
    available: 40,
    in_stock: true,
    images: [],
    ...typed('StoreVariant'),
    ...over,
  });

export const NO_FACTS = { seller: '', manufacturer: '', importer: '', country_of_origin: '', net_quantity: '', best_before: '', shelf_life_days: null, customer_care: '', return_shipping: '', warranty: '', ...typed('StoreProductFacts') };

export const product = (over: Partial<StoreProduct> = {}): StoreProduct => ({
    ...card('puppy', { title: 'Puppy Chicken, Egg & Milk', price: 275, mrp: 290, discount_pct: 5, lowest_price_30d: 290 }),
    sale_ends_at: null,
    facts: NO_FACTS,
    short_description: '',
    available: 40,
    images: ['https://img.test/a.jpg', 'https://img.test/b.jpg'],
    description: '',
    highlights: [],
    specifications: [],
    ingredients: '',
    feeding_guide: '',
    care_instructions: '',
    options: [],
    variants: [],
    default_variant_id: null,
    brand: null,
    breadcrumbs: [{ id: 'dog-food', name: 'Dog food', slug: 'dog-food', ...typed('StoreRef') }],
    facets: [],
    cod_available: true,
    returnable: true,
    return_window_days: 7,
    max_per_order: 10,
    min_order_qty: 1,
    weight_volume: '',
    seo_title: '',
    seo_description: '',
    star_counts: [0, 0, 0, 0, 0],
    faqs: [],
    ...typed('StoreProduct'),
    ...over,
  });

export const order = (over: Partial<StoreOrder> = {}): StoreOrder => ({
  ...typed('StoreOrder'),
  id: 'order-1',
  order_no: 'DUN-1',
  status: 'PENDING',
  payment_method: 'COD',
  payment_state: 'COD_PENDING',
  invoice_no: '',
  items: [{ ...typed('StoreOrderItem'), product_id: 'puppy', variant_id: '', name: 'Puppy food', variant_label: '1 kg', image_url: '', qty: 2, unit_price: 275, line_total: 550, returned_qty: 0 }],
  items_total: 550,
  shipping_charge: 0,
  discount_total: 0,
  amount_paid: 0,
  cod_amount: 550,
  total: 550,
  currency_symbol: '₹',
  shipping_address: { ...typed('StoreAddress'), name: 'Aarav Sharma', phone: '9000000000', line1: '12 Park View', line2: '', landmark: '', city: 'Ghaziabad', state: 'Uttar Pradesh', pincode: '201017', country: 'India' },
  courier_name: '',
  awb: '',
  tracking_url: '',
  etd: '',
  events: [],
  created_at: '2026-12-26T10:00:00.000Z',
  delivered_at: null,
  cancelled_at: null,
  cancel_reason: '',
  can_cancel: false,
  can_return: false,
  return_deadline: null,
  ...over,
});

/** A strip or page banner, as the operator's plainest one comes back. */
export const banner = (id: string, over: Partial<StoreBanner> = {}): StoreBanner => ({
  id,
  kind: 'STRIP',
  dismissible: true,
  theme: 'INK',
  text: `Strip ${id}`,
  icon: 'NONE',
  link: '',
  link_label: '',
  terms_link: '',
  terms_label: '',
  animation: 'NONE',
  marquee_speed: 'NORMAL',
  marquee_direction: 'LEFT',
  pages: [],
  position: 'TOP',
  style: 'PLAIN',
  heading: `Banner ${id}`,
  body: '',
  image_url: '',
  mobile_image_url: '',
  dark_image_url: '',
  dark_mobile_image_url: '',
  image_alt: '',
  ...typed('StoreBanner'),
  ...over,
});

export const blogPost = (slug: string, over: Partial<StoreBlogCard> = {}): StoreBlogCard => ({
  id: slug,
  title: `Post ${slug}`,
  slug,
  topic: 'Food',
  excerpt: 'Short and useful.',
  image_url: `https://img.test/${slug}.webp`,
  dark_image_url: '',
  image_alt: 'A dog eating',
  minutes: 2,
  published_at: '2026-12-20T10:00:00.000Z',
  ...typed('StoreBlogPost'),
  ...over,
});

export const breed = (id: string, over: Partial<StoreBreed> = {}): StoreBreed => ({ id, name: id, pet: 'DOG', image_url: `https://img.test/${id}.jpg`, votes: 0, ...typed('StoreBreed'), ...over });

export const combo = (id: string, over: Partial<StoreCombo> = {}): StoreCombo => ({
  id,
  slug: id,
  name: 'Puppy starter',
  description: '',
  image_url: '',
  items: ['food', 'bowl'].map((product_id) => ({ product_id, variant_id: '', variant_label: '', name: `Puppy ${product_id}`, slug: product_id, image_url: '', quantity: 1, unit_price: 100, ...typed('StoreCartLine') })),
  items_total: 358,
  price: 323,
  saving: 35,
  available: true,
  ...typed('StoreCombo'),
  ...over,
});
