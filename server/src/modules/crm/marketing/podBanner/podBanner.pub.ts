import type { Types } from 'mongoose';
import type { PodBannerDoc } from './podBanner.model';

/**
 * A stored banner as the API answers it: ids as strings, dates as ISO 8601,
 * the layout as JSON text. A TEMPLATE banner stores its choices and no
 * layout; a CUSTOM one the reverse — each is answered as null or empty.
 */
const idOrNull = (value: Types.ObjectId | null | undefined) => (value ? value.toHexString() : null);

function pubTemplate(template: NonNullable<PodBannerDoc['template']>) {
  return {
    style: template.style,
    background_asset_id: idOrNull(template.background_asset_id),
    photo_asset_id: idOrNull(template.photo_asset_id),
    logo_asset_ids: template.logo_asset_ids.map(String),
    sticker_asset_id: idOrNull(template.sticker_asset_id),
    headline: template.headline,
    cta_text: template.cta_text,
  };
}

export function pubBanner(doc: PodBannerDoc) {
  return {
    id: String(doc._id),
    name: doc.name,
    pod_id: String(doc.pod_id),
    pod_title: doc.pod_title,
    pod_start: doc.pod_start.toISOString(),
    club_name: doc.club_name,
    city_name: doc.city_name,
    pod_url: doc.pod_url,
    engine: doc.engine,
    size: doc.size,
    width: doc.width,
    height: doc.height,
    image_url: doc.image_url,
    template: doc.template ? pubTemplate(doc.template) : null,
    design_json: doc.design ? JSON.stringify(doc.design) : '',
    asset_ids: doc.asset_ids.map(String),
    tracking_url: doc.tracking_url,
    created_by_name: doc.created_by_name,
    updated_by_name: doc.updated_by_name,
    created_at: doc.created_at.toISOString(),
    updated_at: doc.updated_at.toISOString(),
  };
}
