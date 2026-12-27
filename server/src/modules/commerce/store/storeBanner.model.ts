import { Schema, model, type Types } from 'mongoose';

/**
 * The pet store's own strips and page banners (Ecomm portal › Banners &
 * strips). A collection of its own: the Website portal's banners live in
 * `website_banners`, are read by the marketing websites only, and never meet
 * these.
 */
export const STORE_BANNER_KINDS = ['STRIP', 'PAGE'] as const;
export const STORE_BANNER_THEMES = ['INK', 'RED', 'SAND', 'LIGHT'] as const;
export const STORE_BANNER_ICONS = ['NONE', 'GIFT', 'OFFER', 'DELIVERY', 'MEGAPHONE', 'STAR', 'PAW', 'INFO'] as const;
export const STORE_STRIP_ANIMATIONS = ['NONE', 'MARQUEE', 'PULSE'] as const;
export const STORE_MARQUEE_SPEEDS = ['SLOW', 'NORMAL', 'FAST'] as const;
export const STORE_MARQUEE_DIRECTIONS = ['LEFT', 'RIGHT'] as const;
export const STORE_BANNER_POSITIONS = ['TOP', 'BOTTOM'] as const;
export const STORE_BANNER_STYLES = ['PLAIN', 'IMAGE'] as const;

export type StoreBannerKind = (typeof STORE_BANNER_KINDS)[number];

export interface IStoreBanner {
  _id: Types.ObjectId;
  /** STRIP: a line above the header of every page. PAGE: a banner on the pages it names. */
  kind: StoreBannerKind;
  /** For the console only; a shopper never sees it. */
  name: string;
  sort_order: number;
  is_active: boolean;
  dismissible: boolean;
  theme: (typeof STORE_BANNER_THEMES)[number];
  text: string;
  icon: (typeof STORE_BANNER_ICONS)[number];
  link: string;
  link_label: string;
  terms_link: string;
  terms_label: string;
  animation: (typeof STORE_STRIP_ANIMATIONS)[number];
  marquee_speed: (typeof STORE_MARQUEE_SPEEDS)[number];
  marquee_direction: (typeof STORE_MARQUEE_DIRECTIONS)[number];
  /** Paths (`/deals`) or patterns ending in a star (every page under /p/); empty is every page. */
  pages: string[];
  position: (typeof STORE_BANNER_POSITIONS)[number];
  style: (typeof STORE_BANNER_STYLES)[number];
  heading: string;
  body: string;
  image_url: string;
  mobile_image_url: string;
  dark_image_url: string;
  dark_mobile_image_url: string;
  image_alt: string;
  starts_at: Date | null;
  ends_at: Date | null;
  created_at: Date;
  updated_at: Date;
}

const text = (maxlength: number) => ({ type: String, default: '', trim: true, maxlength });
const picture = text(1000);

const storeBannerSchema = new Schema<IStoreBanner>(
  {
    kind: { type: String, enum: STORE_BANNER_KINDS, required: true, index: true },
    name: { type: String, required: true, trim: true, maxlength: 80 },
    sort_order: { type: Number, default: 0 },
    is_active: { type: Boolean, default: false },
    dismissible: { type: Boolean, default: true },
    theme: { type: String, enum: STORE_BANNER_THEMES, default: 'INK' },
    text: text(160),
    icon: { type: String, enum: STORE_BANNER_ICONS, default: 'NONE' },
    link: text(500),
    link_label: text(40),
    terms_link: text(500),
    terms_label: text(40),
    animation: { type: String, enum: STORE_STRIP_ANIMATIONS, default: 'NONE' },
    marquee_speed: { type: String, enum: STORE_MARQUEE_SPEEDS, default: 'NORMAL' },
    marquee_direction: { type: String, enum: STORE_MARQUEE_DIRECTIONS, default: 'LEFT' },
    pages: { type: [String], default: [] },
    position: { type: String, enum: STORE_BANNER_POSITIONS, default: 'TOP' },
    style: { type: String, enum: STORE_BANNER_STYLES, default: 'PLAIN' },
    heading: text(120),
    body: text(400),
    image_url: picture,
    mobile_image_url: picture,
    dark_image_url: picture,
    dark_mobile_image_url: picture,
    image_alt: text(160),
    starts_at: { type: Date, default: null },
    ends_at: { type: Date, default: null },
  },
  { collection: 'store_banners', timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' } }
);

export const StoreBannerModel = model<IStoreBanner>('StoreBanner', storeBannerSchema);
