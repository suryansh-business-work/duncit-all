import { Schema, model, type InferSchemaType, type Types } from 'mongoose';
import { MEDIA_ASSET_KINDS, MEDIA_ASSET_SOURCES, MEDIA_LIMITS } from './mediaAsset.types';

/**
 * One image in the Marketing Media Library. Removing it only archives it:
 * a banner made with it keeps its picture, and the file stays on the CDN for
 * any post already scheduled with that banner.
 */
const mediaAssetSchema = new Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: MEDIA_LIMITS.name },
    kind: { type: String, enum: MEDIA_ASSET_KINDS, required: true },
    url: { type: String, required: true },
    thumbnail_url: { type: String, default: '' },
    file_id: { type: String, default: '' },
    mime: { type: String, required: true },
    width: { type: Number, required: true },
    height: { type: Number, required: true },
    size_bytes: { type: Number, required: true },
    tags: { type: [String], default: [] },
    source: { type: String, enum: MEDIA_ASSET_SOURCES, required: true },
    source_url: { type: String, default: '' },
    archived_at: { type: Date, default: null },
    archived_by: { type: Schema.Types.ObjectId, ref: 'User', default: null },
    created_by: { type: Schema.Types.ObjectId, ref: 'User', default: null },
    created_by_name: { type: String, default: '' },
    updated_by: { type: Schema.Types.ObjectId, ref: 'User', default: null },
  },
  { timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' }, collection: 'media_assets' }
);

// The library lists live images by kind, newest first.
mediaAssetSchema.index({ archived_at: 1, kind: 1, created_at: -1 });

export type MediaAssetDoc = InferSchemaType<typeof mediaAssetSchema> & { _id: Types.ObjectId; created_at: Date; updated_at: Date };

export const MediaAssetModel = model('MediaAsset', mediaAssetSchema);
