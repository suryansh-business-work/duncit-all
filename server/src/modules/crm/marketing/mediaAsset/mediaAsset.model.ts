import { Schema, model, type InferSchemaType, type Types } from 'mongoose';
import { MEDIA_ASSET_KINDS, MEDIA_ASSET_SOURCES, MEDIA_ASSET_STORES, MEDIA_LIMITS } from './mediaAsset.types';

/**
 * One file in the Marketing Media Library — an image, a video or a sound
 * file. Removing it only archives it: a banner or reel made with it keeps it,
 * and the file stays in the store for any post already scheduled with it.
 * Records from before folders and the VPS store have no folder_id (the root)
 * and no storage (ImageKit, where every file then lived).
 */
const mediaAssetSchema = new Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: MEDIA_LIMITS.name },
    kind: { type: String, enum: MEDIA_ASSET_KINDS, required: true },
    url: { type: String, required: true },
    thumbnail_url: { type: String, default: '' },
    file_id: { type: String, default: '' },
    mime: { type: String, required: true },
    // 0 for a sound file, or a video whose frame size was not read.
    width: { type: Number, default: 0 },
    height: { type: Number, default: 0 },
    size_bytes: { type: Number, required: true },
    tags: { type: [String], default: [] },
    source: { type: String, enum: MEDIA_ASSET_SOURCES, required: true },
    source_url: { type: String, default: '' },
    folder_id: { type: Schema.Types.ObjectId, ref: 'MediaFolder', default: null },
    storage: { type: String, enum: MEDIA_ASSET_STORES, default: 'IMAGEKIT' },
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
// A folder lists its live files, newest first.
mediaAssetSchema.index({ archived_at: 1, folder_id: 1, created_at: -1 });

export type MediaAssetDoc = InferSchemaType<typeof mediaAssetSchema> & { _id: Types.ObjectId; created_at: Date; updated_at: Date };

export const MediaAssetModel = model('MediaAsset', mediaAssetSchema);
