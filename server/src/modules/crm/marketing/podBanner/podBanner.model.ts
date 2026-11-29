import { Schema, model, type InferSchemaType, type Types } from 'mongoose';
import { BANNER_STYLES } from '../podPromo/podPromo.types';
import { BANNER_LIMITS, POD_BANNER_ENGINES, POD_BANNER_SIZES } from './podBanner.types';

/** What a TEMPLATE banner was made from, so it can be drawn again with one change. */
const templateSchema = new Schema(
  {
    // Null means "picked from the pod's category"; mongoose's enum check skips null.
    style: { type: String, enum: BANNER_STYLES, default: null },
    background_asset_id: { type: Schema.Types.ObjectId, ref: 'MediaAsset', default: null },
    photo_asset_id: { type: Schema.Types.ObjectId, ref: 'MediaAsset', default: null },
    logo_asset_ids: { type: [Schema.Types.ObjectId], ref: 'MediaAsset', default: [] },
    sticker_asset_id: { type: Schema.Types.ObjectId, ref: 'MediaAsset', default: null },
    headline: { type: String, default: '' },
    cta_text: { type: String, default: '' },
  },
  { _id: false }
);

/**
 * One banner in Marketing › Banners. The pod's title, start, club and city
 * are copied in when it is drawn, so the list reads without a join and still
 * says what a banner was for after the pod changes. The picture is a file on
 * the CDN; deleting the record never deletes it.
 */
const podBannerSchema = new Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: BANNER_LIMITS.name },
    pod_id: { type: Schema.Types.ObjectId, ref: 'Pod', required: true },
    pod_title: { type: String, default: '' },
    pod_start: { type: Date, required: true },
    club_name: { type: String, default: '' },
    city_name: { type: String, default: '' },
    pod_url: { type: String, default: '' },
    engine: { type: String, enum: POD_BANNER_ENGINES, required: true },
    size: { type: String, enum: POD_BANNER_SIZES, required: true },
    width: { type: Number, required: true },
    height: { type: Number, required: true },
    image_url: { type: String, required: true },
    template: { type: templateSchema, default: null },
    design: { type: Schema.Types.Mixed, default: null },
    asset_ids: { type: [Schema.Types.ObjectId], ref: 'MediaAsset', default: [] },
    tracking_url: { type: String, default: '' },
    short_link_id: { type: Schema.Types.ObjectId, ref: 'ShortLink', default: null },
    created_by: { type: Schema.Types.ObjectId, ref: 'User', default: null },
    created_by_name: { type: String, default: '' },
    updated_by: { type: Schema.Types.ObjectId, ref: 'User', default: null },
    updated_by_name: { type: String, default: '' },
  },
  { timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' }, collection: 'pod_banners' }
);

podBannerSchema.index({ created_at: -1 });
podBannerSchema.index({ pod_id: 1, created_at: -1 });

export type PodBannerDoc = InferSchemaType<typeof podBannerSchema> & { _id: Types.ObjectId; created_at: Date; updated_at: Date };

export const PodBannerModel = model('PodBanner', podBannerSchema);
