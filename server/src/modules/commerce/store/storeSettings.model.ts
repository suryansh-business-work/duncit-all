import { Schema, model, type Document } from 'mongoose';

/**
 * The pet store's own settings — one document, edited from the ecomm portal.
 *
 * Money rules that belong to the WHOLE platform (currency, GST, the platform
 * fee, dummy mode) stay in FinanceSettings and are read from there; this holds
 * only what is the store's to decide: whether it is open, who may check out and
 * how, when shipping is free, and the copy on its own pages.
 */
export interface IStoreSocialLink {
  label: string;
  url: string;
}

/**
 * The festive looks the storefront ships: each recolours the store from its own
 * design tokens and plays its own light animation; NONE keeps the house look.
 * The storefront keeps one token set + effect per key (website/ecomm-store
 * `theme/occasions`), so a key added here needs its entry there and in the SDL.
 */
export const STORE_OCCASION_THEMES = [
  'NONE',
  'DIWALI',
  'HOLI',
  'DUSSEHRA',
  'NAVRATRI',
  'DURGA_PUJA',
  'GANESH_CHATURTHI',
  'JANMASHTAMI',
  'MAKAR_SANKRANTI',
  'LOHRI',
  'PONGAL',
  'ONAM',
  'RAKSHA_BANDHAN',
  'KARWA_CHAUTH',
  'BAISAKHI',
  'GURU_NANAK_JAYANTI',
  'EID',
  'CHRISTMAS',
  'HALLOWEEN',
  'NEW_YEAR',
  'VALENTINES_DAY',
  'EASTER',
  'FRIENDSHIP_DAY',
  'MOTHERS_DAY',
  'FATHERS_DAY',
  'APRIL_FOOLS',
  'INDEPENDENCE_DAY',
  'REPUBLIC_DAY',
  'GANDHI_JAYANTI',
  'CHILDRENS_DAY',
  'WOMENS_DAY',
  'YOGA_DAY',
  'EARTH_DAY',
  'CHHATH_PUJA',
] as const;

export type StoreOccasionTheme = (typeof STORE_OCCASION_THEMES)[number];

/** A payment method the footer shows as accepted — the operator uploads its mark. */
export interface IStorePaymentBadge {
  label: string;
  image_url: string;
}

/** A header or footer link the operator sets: a same-site path or an https URL. */
export interface IStoreNavLink {
  label: string;
  link: string;
}

/**
 * A festive window. While "now" sits inside it the store swaps its logo,
 * favicon and background (and, when set, the announcement bar) for these, and
 * repaints itself in `theme`'s tokens with that theme's animation.
 * Overlapping windows: the higher `sort_order` wins, ties to the later start.
 */
export interface IStoreOccasion {
  slug: string;
  label: string;
  theme: StoreOccasionTheme;
  /** Off: the theme's colours only, no animation. */
  effects_enabled: boolean;
  /** A short festive line over the home page's first banner, e.g. "Happy Diwali". */
  greeting: string;
  starts_at: Date;
  ends_at: Date;
  logo_url: string;
  favicon_url: string;
  background_url: string;
  background_color: string;
  announcement_text: string;
  is_active: boolean;
  sort_order: number;
}

/** A Meta Pixel ID: digits only — twin of `META_PIXEL_ID` in @duncit/regex (rule 40). */
export const META_PIXEL_RE = /^\d{8,20}$/;

export interface IStoreSettings extends Document {
  singleton_key: string;
  store_enabled: boolean;
  store_name: string;
  tagline: string;
  logo_url: string;
  favicon_url: string;
  support_email: string;
  support_phone: string;
  whatsapp_number: string;
  announcement_enabled: boolean;
  announcement_text: string;
  announcement_link: string;
  guest_checkout_enabled: boolean;
  /** The Tech-portal RAZORPAY entry online payments use; '' = the default entry. */
  razorpay_account: string;
  cod_enabled: boolean;
  cod_fee: number;
  cod_min_order: number;
  cod_max_order: number;
  cod_requires_otp: boolean;
  cod_blocked_pincodes: string[];
  prepaid_discount_pct: number;
  min_order_value: number;
  free_shipping_above: number;
  flat_shipping_fee: number;
  max_qty_per_line: number;
  returns_enabled: boolean;
  return_window_days: number;
  return_reasons: string[];
  cancel_reasons: string[];
  restock_on_cancel: boolean;
  autoship_enabled: boolean;
  autoship_discount_pct: number;
  autoship_frequencies: number[];
  seo_title: string;
  seo_description: string;
  og_image_url: string;
  shipping_policy_html: string;
  returns_policy_html: string;
  terms_html: string;
  about_html: string;
  social_links: IStoreSocialLink[];
  payment_badges: IStorePaymentBadge[];
  /** The Meta Pixel the store's pages load once marketing cookies are allowed; '' loads none. */
  meta_pixel_id: string;
  /** The phone home page's greeting line; '' shows none. */
  home_greeting: string;
  /** The desktop header's links after "Shop by pet"; empty lists the menu aisles automatically. */
  nav_links: IStoreNavLink[];
  /** Extra links in the footer's About column. */
  footer_links: IStoreNavLink[];
  /** The clubs (by slug) whose upcoming pods the store lists as pet pods; empty lists none. */
  pet_pod_clubs: string[];
  /** The home-page design this store's sections were last laid out for (`migrateHomeDesign`). */
  home_design: number;
  /** The last batch of breeds, combos and filters added to this store (`migrateStoreContent`). */
  content_batch: number;
  /**
   * Legacy: the pincode list once kept here. `migrateServiceablePincodes` moves
   * it into StoreServiceablePincode and empties it; nothing else reads it.
   */
  serviceable_pincodes_enabled: boolean;
  serviceable_pincodes: string[];
  occasions: IStoreOccasion[];
  updated_by_id: string | null;
  created_at: Date;
  updated_at: Date;
}

const socialLinkSchema = new Schema<IStoreSocialLink>(
  {
    label: { type: String, default: '', trim: true, maxlength: 40 },
    url: { type: String, default: '', trim: true, maxlength: 500 },
  },
  { _id: false }
);

const paymentBadgeSchema = new Schema<IStorePaymentBadge>(
  {
    label: { type: String, default: '', trim: true, maxlength: 40 },
    image_url: { type: String, default: '', trim: true, maxlength: 500 },
  },
  { _id: false }
);

const navLinkSchema = new Schema<IStoreNavLink>(
  {
    label: { type: String, default: '', trim: true, maxlength: 40 },
    link: { type: String, default: '', trim: true, maxlength: 500 },
  },
  { _id: false }
);

const occasionSchema = new Schema<IStoreOccasion>(
  {
    slug: { type: String, required: true, trim: true, lowercase: true, maxlength: 60 },
    label: { type: String, required: true, trim: true, maxlength: 60 },
    theme: { type: String, enum: STORE_OCCASION_THEMES, default: 'NONE' },
    effects_enabled: { type: Boolean, default: true },
    greeting: { type: String, default: '', trim: true, maxlength: 80 },
    starts_at: { type: Date, required: true },
    ends_at: { type: Date, required: true },
    logo_url: { type: String, default: '', trim: true },
    favicon_url: { type: String, default: '', trim: true },
    background_url: { type: String, default: '', trim: true },
    background_color: { type: String, default: '', trim: true, maxlength: 20 },
    announcement_text: { type: String, default: '', trim: true, maxlength: 200 },
    is_active: { type: Boolean, default: true },
    sort_order: { type: Number, default: 0 },
  },
  { _id: false }
);

const storeSettingsSchema = new Schema<IStoreSettings>(
  {
    singleton_key: { type: String, default: 'store', unique: true },
    store_enabled: { type: Boolean, default: false },
    store_name: { type: String, default: 'Duncit Pet Store', trim: true, maxlength: 80 },
    tagline: { type: String, default: '', trim: true, maxlength: 160 },
    logo_url: { type: String, default: '', trim: true },
    favicon_url: { type: String, default: '', trim: true },
    support_email: { type: String, default: '', trim: true, lowercase: true, maxlength: 254 },
    support_phone: { type: String, default: '', trim: true, maxlength: 24 },
    whatsapp_number: { type: String, default: '', trim: true, maxlength: 24 },
    announcement_enabled: { type: Boolean, default: false },
    announcement_text: { type: String, default: '', trim: true, maxlength: 200 },
    announcement_link: { type: String, default: '', trim: true, maxlength: 500 },
    guest_checkout_enabled: { type: Boolean, default: true },
    razorpay_account: { type: String, default: '', trim: true },
    cod_enabled: { type: Boolean, default: false },
    cod_fee: { type: Number, default: 0, min: 0, max: 10000 },
    cod_min_order: { type: Number, default: 0, min: 0 },
    cod_max_order: { type: Number, default: 0, min: 0 },
    cod_requires_otp: { type: Boolean, default: true },
    cod_blocked_pincodes: { type: [String], default: [] },
    prepaid_discount_pct: { type: Number, default: 0, min: 0, max: 50 },
    min_order_value: { type: Number, default: 0, min: 0 },
    free_shipping_above: { type: Number, default: 0, min: 0 },
    flat_shipping_fee: { type: Number, default: 0, min: 0 },
    max_qty_per_line: { type: Number, default: 10, min: 1, max: 999 },
    returns_enabled: { type: Boolean, default: true },
    return_window_days: { type: Number, default: 7, min: 0, max: 365 },
    return_reasons: { type: [String], default: [] },
    cancel_reasons: { type: [String], default: [] },
    restock_on_cancel: { type: Boolean, default: true },
    autoship_enabled: { type: Boolean, default: false },
    autoship_discount_pct: { type: Number, default: 0, min: 0, max: 50 },
    autoship_frequencies: { type: [Number], default: [] },
    seo_title: { type: String, default: '', trim: true, maxlength: 160 },
    seo_description: { type: String, default: '', trim: true, maxlength: 320 },
    og_image_url: { type: String, default: '', trim: true },
    shipping_policy_html: { type: String, default: '', maxlength: 50000 },
    returns_policy_html: { type: String, default: '', maxlength: 50000 },
    terms_html: { type: String, default: '', maxlength: 50000 },
    about_html: { type: String, default: '', maxlength: 50000 },
    social_links: { type: [socialLinkSchema], default: [] },
    payment_badges: { type: [paymentBadgeSchema], default: [] },
    meta_pixel_id: { type: String, default: '', trim: true, maxlength: 20 },
    home_greeting: { type: String, default: '', trim: true, maxlength: 80 },
    nav_links: { type: [navLinkSchema], default: [] },
    footer_links: { type: [navLinkSchema], default: [] },
    pet_pod_clubs: { type: [String], default: [] },
    home_design: { type: Number, default: 0 },
    content_batch: { type: Number, default: 0 },
    serviceable_pincodes_enabled: { type: Boolean, default: false },
    serviceable_pincodes: { type: [String], default: [] },
    occasions: { type: [occasionSchema], default: [] },
    updated_by_id: { type: String, default: null },
  },
  { timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' } }
);

export const StoreSettingsModel = model<IStoreSettings>('StoreSettings', storeSettingsSchema);

/**
 * The festive window open at `nowMs`, if any — inactive windows and unusable
 * dates are ignored; when several overlap the highest `sort_order` wins, ties
 * going to the later start. Twin of `resolveActiveOccasion` in @duncit/datetime,
 * which the server cannot import (rule 40).
 */
export function activeOccasionAt(occasions: readonly IStoreOccasion[], nowMs: number): IStoreOccasion | null {
  let best: IStoreOccasion | null = null;
  for (const occasion of occasions) {
    if (occasion.is_active === false) continue;
    const start = occasion.starts_at?.getTime();
    const end = occasion.ends_at?.getTime();
    if (!Number.isFinite(start) || !Number.isFinite(end) || nowMs < start || nowMs > end) continue;
    const better =
      !best ||
      occasion.sort_order > best.sort_order ||
      (occasion.sort_order === best.sort_order && start > best.starts_at.getTime());
    if (better) best = occasion;
  }
  return best;
}

/** The one settings document, created on first read with every default. */
export async function getStoreSettings(): Promise<IStoreSettings> {
  return StoreSettingsModel.findOneAndUpdate(
    { singleton_key: 'store' },
    { $setOnInsert: { singleton_key: 'store' } },
    { upsert: true, new: true, setDefaultsOnInsert: true }
  ).exec() as Promise<IStoreSettings>;
}
