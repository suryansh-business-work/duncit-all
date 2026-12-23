import { Schema, model, type Types } from 'mongoose';
import { WX_SITES, type WxSite } from '../shared/wx.types';
import {
  BANNER_KINDS,
  BANNER_POSITIONS,
  BANNER_THEMES,
  MARQUEE_DIRECTIONS,
  MARQUEE_SPEEDS,
  PAGE_BANNER_STYLES,
  STRIP_ANIMATIONS,
  STRIP_ICONS,
  type BannerKind,
  type BannerPosition,
  type BannerTheme,
  type MarqueeDirection,
  type MarqueeSpeed,
  type PageBannerStyle,
  type StripAnimation,
  type StripIcon,
} from './wxBanner.types';

/**
 * One banner of Website portal › Banners. A STRIP sits above the header of
 * every page of its websites; a PAGE banner sits on the pages it names, at
 * its position. Fields of the other kind keep their defaults.
 */
export interface WxBannerDoc {
  _id: Types.ObjectId;
  kind: BannerKind;
  /** TS-XXXXXX or PB-XXXXXX: how the figures, the links' utm_campaign and the console name it. */
  track_id: string;
  /** For the console only; a visitor never sees it. */
  name: string;
  sites: WxSite[];
  /** Higher shows first: a strip higher up, a banner before others in its place. */
  priority: number;
  enabled: boolean;
  dismissible: boolean;
  theme: BannerTheme;
  link_url: string;
  link_label: string;
  // Strip
  text: string;
  icon: StripIcon;
  terms_url: string;
  terms_label: string;
  animation: StripAnimation;
  marquee_speed: MarqueeSpeed;
  marquee_direction: MarqueeDirection;
  // Page banner
  /** Route patterns (`/`, `/blog/*`); empty is every page. */
  pages: string[];
  position: BannerPosition;
  style: PageBannerStyle;
  heading: string;
  body: string;
  image_desktop: string;
  image_mobile: string;
  image_alt: string;
  created_by: string;
  updated_by: string;
  created_at: Date;
  updated_at: Date;
}

const text = { type: String, default: '', trim: true } as const;

const bannerSchema = new Schema<WxBannerDoc>(
  {
    kind: { type: String, enum: BANNER_KINDS, required: true },
    track_id: { type: String, required: true, unique: true },
    name: { type: String, required: true, trim: true },
    sites: { type: [String], enum: WX_SITES, default: [] },
    priority: { type: Number, default: 0 },
    enabled: { type: Boolean, default: false },
    dismissible: { type: Boolean, default: true },
    theme: { type: String, enum: BANNER_THEMES, default: 'BRAND' },
    link_url: text,
    link_label: text,
    text,
    icon: { type: String, enum: STRIP_ICONS, default: 'NONE' },
    terms_url: text,
    terms_label: text,
    animation: { type: String, enum: STRIP_ANIMATIONS, default: 'NONE' },
    marquee_speed: { type: String, enum: MARQUEE_SPEEDS, default: 'NORMAL' },
    marquee_direction: { type: String, enum: MARQUEE_DIRECTIONS, default: 'LEFT' },
    pages: { type: [String], default: [] },
    position: { type: String, enum: BANNER_POSITIONS, default: 'TOP' },
    style: { type: String, enum: PAGE_BANNER_STYLES, default: 'PLAIN' },
    heading: text,
    body: text,
    image_desktop: text,
    image_mobile: text,
    image_alt: text,
    created_by: { type: String, required: true },
    updated_by: { type: String, required: true },
  },
  { collection: 'website_banners', timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' } }
);

// The websites read the enabled ones; the console lists one kind by priority.
bannerSchema.index({ enabled: 1 });
bannerSchema.index({ kind: 1, priority: -1 });

export const WxBannerModel = model<WxBannerDoc>('WebsiteBanner', bannerSchema);
