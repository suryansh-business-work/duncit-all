import { LOGO_H, LOGO_W, M, startCanvas, type ImageSlot, type SlideContext, type SlidePlan } from '../podPromo/banner/banner.layout';
import { coverRowTop, coverSlide } from '../podPromo/banner/banner.slides';
import { BANNER_FAMILIES, type BannerFamily, type PhotoTreatment } from '../podPromo/banner/banner.theme';
import { pickPalette } from '../podPromo/banner/banner.palette';
import { bundledWordmark, dominantColor, type FitBox } from '../podPromo/banner/banner.images';
import { isLight } from '../podPromo/banner/banner.render';
import type { SlideCopy } from '../podPromo/banner/banner.copy';
import type { BannerStyle } from '../podPromo/podPromo.types';
import type { CanvasSpec, ComposeLayer } from './podBanner.compose';
import { landscapeCover, landscapeRowTop } from './podBanner.landscape';
import { POD_BANNER_DIMENSIONS, type PodBannerSize } from './podBanner.types';

/**
 * A TEMPLATE banner: the Pod Promos cover in the chosen style and size, with
 * the person's Media Library images on it — a background under everything, a
 * photo where the style puts one, up to three logos in a row at the top right
 * beside the brand logo, and a sticker just above the button.
 */
export interface TemplatePictures {
  photo?: Buffer;
  background?: Buffer;
  /** The admin's brand logo; the bundled wordmark is drawn without one. */
  brand?: Buffer;
  logos: Buffer[];
  sticker?: Buffer;
}

const LOGO_GAP = 24;
const LOGO_MAX_W = 200;
const STICKER_SHARE = 0.22;

/** The logo boxes, right to left from the right margin, never reaching the brand logo on the left. */
export function logoRow(width: number, count: number): FitBox[] {
  if (count <= 0) return [];
  const room = width - 2 * M - LOGO_W - LOGO_GAP;
  const w = Math.min(LOGO_MAX_W, Math.floor((room - LOGO_GAP * (count - 1)) / count));
  return Array.from({ length: count }, (_, i) => ({ source: 'logo', x: width - M - (i + 1) * w - i * LOGO_GAP, y: M, w, h: LOGO_H, shape: 'rect', fit: 'contain' }));
}

/** The sticker's box: bottom right, just above the button row, never up into the logos. */
export function stickerBox(width: number, height: number, rowTop: number): FitBox {
  const side = Math.round(Math.min(width, height) * STICKER_SHARE);
  const y = Math.max(M + LOGO_H + 16, rowTop - 24 - side);
  return { source: 'sticker', x: width - M - side, y, w: side, h: side, shape: 'rect', fit: 'contain' };
}

/** How the style's photo treatment changes with a background: alone it is the full-bleed picture; with a photo the photo goes in a panel over it. */
export function coverTreatment(hasBackground: boolean, hasPhoto: boolean): PhotoTreatment | null {
  if (!hasBackground) return null;
  return hasPhoto ? 'panel' : 'full';
}

export interface TemplatePlan {
  plan: SlidePlan;
  logos: FitBox[];
  sticker: FitBox | null;
}

/** Where everything goes, before any picture is read. */
export function planTemplate(ctx: SlideContext, size: PodBannerSize, counts: { logos: number; sticker: boolean }): TemplatePlan {
  const landscape = size === 'LANDSCAPE';
  const plan = landscape ? landscapeCover(ctx) : coverSlide(ctx);
  const rowTop = landscape ? landscapeRowTop(ctx.height) : coverRowTop(ctx.height);
  return { plan, logos: logoRow(ctx.width, counts.logos), sticker: counts.sticker ? stickerBox(ctx.width, ctx.height, rowTop) : null };
}

function familyFor(style: BannerStyle, treatment: PhotoTreatment | null): BannerFamily {
  const family = BANNER_FAMILIES[style];
  return treatment ? { ...family, cover_photo: treatment } : family;
}

/** The cover only ever asks for its photo and the brand logo; the brand logo falls back to the bundled wordmark. */
function pictureFor(slot: ImageSlot, plan: SlidePlan, photo: Buffer | undefined, brand: Buffer | undefined): Buffer | null | undefined {
  if (slot.source === 'photo') return photo;
  if (slot.source === 'brand_logo') return brand ?? bundledWordmark(isLight(plan.background));
  return null;
}

function slotLayers(plan: SlidePlan, layer: ImageSlot['layer'], photo: Buffer | undefined, brand: Buffer | undefined): ComposeLayer[] {
  const out: ComposeLayer[] = [];
  for (const slot of plan.images.filter((item) => item.layer === layer)) {
    const image = pictureFor(slot, plan, photo, brand);
    if (image) out.push({ image, box: slot });
  }
  return out;
}

export async function templateLayers(input: { size: PodBannerSize; style: BannerStyle; copy: SlideCopy; pictures: TemplatePictures }): Promise<{ canvas: CanvasSpec; layers: ComposeLayer[] }> {
  const { pictures } = input;
  const { width, height } = POD_BANNER_DIMENSIONS[input.size];
  const treatment = coverTreatment(!!pictures.background, !!pictures.photo);
  const photo = treatment === 'full' ? pictures.background : pictures.photo;
  const underlay = treatment === 'panel' ? pictures.background : undefined;
  const family = familyFor(input.style, treatment);
  const palette = pickPalette(family, await dominantColor(photo ?? underlay ?? null));
  const ctx: SlideContext = {
    width,
    height,
    family,
    palette,
    copy: input.copy,
    has: { photo: !!photo, venue_photo: false, host_photo: false, brand_logo: true, venue_logo: false, host_logo: false },
  };
  const { plan, logos, sticker } = planTemplate(ctx, input.size, { logos: pictures.logos.length, sticker: !!pictures.sticker });
  const layers: ComposeLayer[] = [];
  if (underlay) {
    // The background fills the canvas under a scrim, so the style's words still read on it.
    layers.push(
      { image: underlay, box: { source: 'background', x: 0, y: 0, w: width, h: height, shape: 'rect', fit: 'cover' } },
      { svg: startCanvas(ctx, true).toString() }
    );
  }
  layers.push(...slotLayers(plan, 'under', photo, pictures.brand), { svg: plan.svg }, ...slotLayers(plan, 'over', photo, pictures.brand));
  pictures.logos.forEach((image, i) => layers.push({ image, box: logos[i] }));
  if (pictures.sticker && sticker) layers.push({ image: pictures.sticker, box: sticker });
  return { canvas: { width, height, background: plan.background }, layers };
}
