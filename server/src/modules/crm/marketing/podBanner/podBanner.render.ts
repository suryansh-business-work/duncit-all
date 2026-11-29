import { GraphQLError } from 'graphql';
import { logs } from '@observability/log';
import { uploadToImagekit } from '@modules/platform/upload/upload.service';
import { mediaRoot } from '@modules/platform/upload/mediaFolders';
import { loadPromoSettings } from '../podPromo/podPromo.settings';
import { loadPodBannerData, type PodBannerData } from '../podPromo/podPromo.pod';
import { ensureTrackingLink, type TrackingLink } from '../podPromo/podPromo.link';
import { brandLogoUrl } from '../podPromo/podPromo.generate';
import { loadCopy } from '../podPromo/podPromo.copy';
import { templateCopy } from '../podPromo/banner/banner.copy';
import { styleForCategories } from '../podPromo/banner/banner.styleMap';
import { bundledWordmark, fetchImage, qrPng } from '../podPromo/banner/banner.images';
import { isLight } from '../podPromo/banner/banner.render';
import type { MediaAssetDoc } from '../mediaAsset/mediaAsset.model';
import { composeJpeg } from './podBanner.compose';
import { templateLayers } from './podBanner.template';
import { designLayers, neededPictures } from './podBanner.custom';
import type { TemplateAssets } from './podBanner.assets';
import type { BannerDesign } from './podBanner.design';
import type { TemplateChoices } from './podBanner.input';
import { POD_BANNER_DIMENSIONS, type PodBannerEngine, type PodBannerSize } from './podBanner.types';

/**
 * Drawing a banner and putting it on the CDN. Both engines start from the
 * same context — the pod as it is now and its tracking link (the one its
 * promotions use, so every banner's clicks count on one link) — and end in
 * the same composer. A failure to draw or upload is reported plainly; nothing
 * is saved before both have worked.
 */
export interface BannerContext {
  data: PodBannerData;
  link: TrackingLink;
  /** The promotions' button text, used when a banner names none. */
  cta: string;
}

export async function bannerContext(podId: string, userId: string): Promise<BannerContext> {
  const settings = await loadPromoSettings();
  const data = await loadPodBannerData(podId);
  const link = await ensureTrackingLink(data, settings.utm_prefix, userId);
  return { data, link, cta: settings.cta_text };
}

const fetchOrNull = (url: string | null | undefined) => (url ? fetchImage(url) : Promise.resolve(null));
const present = (bytes: Buffer | null): bytes is Buffer => bytes !== null;

/** Run a drawing or upload step; anything but a refusal becomes one plain error, logged with its cause. */
async function step<T>(what: 'drawn' | 'uploaded', run: () => Promise<T>): Promise<T> {
  try {
    return await run();
  } catch (error) {
    if (error instanceof GraphQLError) throw error;
    logs.server.error('pod-banner', what, { error, msg: `a banner could not be ${what}` });
    throw new GraphQLError(`The banner could not be ${what}. Try again; if it keeps failing, report it.`, { extensions: { code: 'INTERNAL_SERVER_ERROR' } });
  }
}

export function drawTemplate(ctx: BannerContext, size: PodBannerSize, choices: TemplateChoices, assets: TemplateAssets): Promise<Buffer> {
  return step('drawn', async () => {
    const base = templateCopy(ctx.data, await loadCopy(), { cta: choices.cta_text || ctx.cta, trackingUrl: ctx.link.short_url });
    const copy = choices.headline ? { ...base, title: choices.headline } : base;
    // A background alone becomes the full-bleed picture, so the pod's own photo is only the default without one.
    const photoUrl = assets.photo?.url ?? (assets.background ? null : ctx.data.photo_urls[0]);
    const [photo, background, brand, sticker, ...logos] = await Promise.all([
      fetchOrNull(photoUrl),
      fetchOrNull(assets.background?.url),
      fetchOrNull(await brandLogoUrl()),
      fetchOrNull(assets.sticker?.url),
      ...assets.logos.map((asset) => fetchImage(asset.url)),
    ]);
    const { canvas, layers } = await templateLayers({
      size,
      style: choices.style ?? styleForCategories(ctx.data.category_names),
      copy,
      pictures: { photo: photo ?? undefined, background: background ?? undefined, brand: brand ?? undefined, sticker: sticker ?? undefined, logos: logos.filter(present) },
    });
    return composeJpeg(canvas, layers);
  });
}

async function pictureBytes(key: string, ctx: BannerContext, assets: Map<string, MediaAssetDoc>, backgroundColor: string): Promise<Buffer | null> {
  const [kind, ref = ''] = key.split(':');
  if (kind === 'asset') return fetchOrNull(assets.get(ref)?.url);
  if (kind === 'pod_photo') return fetchOrNull(ctx.data.photo_urls[Number(ref)]);
  if (kind === 'qr') return qrPng(ctx.link.short_url, Math.max(64, Number(ref)));
  if (kind === 'venue_logo') return fetchOrNull(ctx.data.venue?.kit.logo_url);
  if (kind === 'host_logo') return fetchOrNull(ctx.data.host?.kit.logo_url);
  return (await fetchOrNull(await brandLogoUrl())) ?? bundledWordmark(isLight(backgroundColor));
}

export function drawCustom(ctx: BannerContext, size: PodBannerSize, design: BannerDesign, assets: Map<string, MediaAssetDoc>): Promise<Buffer> {
  return step('drawn', async () => {
    const keys = neededPictures(design);
    const bytes = await Promise.all(keys.map((key) => pictureBytes(key, ctx, assets, design.background.color)));
    const book = new Map<string, Buffer>();
    keys.forEach((key, i) => {
      const found = bytes[i];
      if (found) book.set(key, found);
    });
    const dims = POD_BANNER_DIMENSIONS[size];
    return composeJpeg({ ...dims, background: design.background.color }, designLayers(design, dims, book));
  });
}

/** Where a pod's banners land: by environment, then the pod. */
export const bannerFolder = (podId: string) => `${mediaRoot()}/marketing/banners/${podId}`;

export function uploadBanner(jpeg: Buffer, podId: string, size: PodBannerSize, engine: PodBannerEngine): Promise<string> {
  return step('uploaded', async () => {
    const uploaded = await uploadToImagekit({ fileBytes: jpeg, fileName: `${size.toLowerCase()}-${engine.toLowerCase()}.jpg`, folder: bannerFolder(podId), tags: ['pod-banner'] });
    return uploaded.url;
  });
}
