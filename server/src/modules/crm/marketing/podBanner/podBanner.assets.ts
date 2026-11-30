import { liveAssets } from '../mediaAsset/mediaAsset.service';
import type { MediaAssetDoc } from '../mediaAsset/mediaAsset.model';
import type { MediaAssetKind } from '../mediaAsset/mediaAsset.types';
import { badField } from '../mediaAsset/mediaAsset.errors';
import type { PodBannerData } from '../podPromo/podPromo.pod';
import type { BannerDesign } from './podBanner.design';
import type { TemplateChoices } from './podBanner.input';

/**
 * The Media Library images a banner names, checked before anything is drawn:
 * each must exist, not be removed, and be the kind its place takes. A layout
 * may also only ask for a pod photo the pod has and a partner logo the venue
 * or host gave — each refusal names the value to change.
 */
export interface TemplateAssets {
  background?: MediaAssetDoc;
  photo?: MediaAssetDoc;
  logos: MediaAssetDoc[];
  sticker?: MediaAssetDoc;
}

const GONE = 'That Media Library image does not exist or was removed.';

async function assetMap(ids: readonly string[]): Promise<Map<string, MediaAssetDoc>> {
  return new Map((await liveAssets(ids)).map((asset) => [String(asset._id), asset] as const));
}

function pick(found: Map<string, MediaAssetDoc>, field: string, id: string, kinds: readonly MediaAssetKind[]): MediaAssetDoc {
  const asset = found.get(id);
  if (!asset) throw badField(field, GONE);
  if (!kinds.includes(asset.kind)) throw badField(field, `Pick a ${kinds.join(' or ')} image; this one is a ${asset.kind}.`);
  return asset;
}

export async function templateAssets(choices: TemplateChoices): Promise<TemplateAssets> {
  const { background_asset_id: bg, photo_asset_id: photo, logo_asset_ids: logos, sticker_asset_id: sticker } = choices;
  const found = await assetMap([bg, photo, sticker, ...logos].filter((id): id is string => !!id));
  return {
    background: bg ? pick(found, 'background_asset_id', bg, ['BACKGROUND']) : undefined,
    photo: photo ? pick(found, 'photo_asset_id', photo, ['PHOTO', 'BACKGROUND']) : undefined,
    logos: logos.map((id, i) => pick(found, `logo_asset_ids.${i}`, id, ['LOGO'])),
    sticker: sticker ? pick(found, 'sticker_asset_id', sticker, ['STICKER']) : undefined,
  };
}

export const templateAssetIds = (assets: TemplateAssets): string[] =>
  [assets.background, assets.photo, ...assets.logos, assets.sticker].filter((asset): asset is MediaAssetDoc => !!asset).map((asset) => String(asset._id));

function checkPodPhoto(field: string, index: number, data: PodBannerData): void {
  const count = data.photo_urls.length;
  if (index >= count) throw badField(field, count === 0 ? 'The pod has no photos.' : `The pod has ${count} photo(s); use an index from 0 to ${count - 1}.`);
}

/** The library image an image layer names; the layout's own rules already tie asset_id to source asset. */
const assetOf = (layer: BannerDesign['layers'][number]) => (layer.type === 'image' ? layer.asset_id : undefined);

/** The library images a layout uses, by id; throws on the first value that cannot be drawn. */
export async function designAssets(design: BannerDesign, data: PodBannerData): Promise<Map<string, MediaAssetDoc>> {
  const { background } = design;
  const wanted = [background.asset_id, ...design.layers.map(assetOf)];
  const found = await assetMap(wanted.filter((id): id is string => !!id));
  if (background.asset_id) pick(found, 'design_json.background.asset_id', background.asset_id, ['BACKGROUND', 'PHOTO']);
  if (background.pod_photo !== undefined) checkPodPhoto('design_json.background.pod_photo', background.pod_photo, data);
  design.layers.forEach((layer, i) => {
    const at = `design_json.layers.${i}`;
    const assetId = assetOf(layer);
    if (assetId) pick(found, `${at}.asset_id`, assetId, ['LOGO', 'BACKGROUND', 'PHOTO', 'STICKER']);
    if (layer.type !== 'image') return;
    if (layer.source === 'pod_photo') checkPodPhoto(`${at}.index`, layer.index ?? 0, data);
    if (layer.source === 'venue_logo' && !data.venue?.kit.logo_url) throw badField(`${at}.source`, 'The venue gave no logo.');
    if (layer.source === 'host_logo' && !data.host?.kit.logo_url) throw badField(`${at}.source`, 'The host gave no logo.');
  });
  return found;
}
