import { Schema, model, type InferSchemaType, type Types } from 'mongoose';
import { FOLDER_LIMITS, MEDIA_FOLDER_SOURCES, MEDIA_STORAGE_CHOICES } from './mediaAsset.types';

/**
 * A folder in the Marketing Media Library. A LIBRARY folder holds library
 * files and names the store new files in it go to; a DRIVE folder is a link to
 * a Google Drive folder that is listed live through Duncit's Drive account and
 * never copied. Folders nest (parent_id null is the top level). Removing one
 * only archives it, and only once it is empty.
 */
const mediaFolderSchema = new Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: FOLDER_LIMITS.name },
    parent_id: { type: Schema.Types.ObjectId, ref: 'MediaFolder', default: null },
    source: { type: String, enum: MEDIA_FOLDER_SOURCES, required: true },
    storage: { type: String, enum: MEDIA_STORAGE_CHOICES, default: 'AUTO' },
    drive_folder_id: { type: String, default: '' },
    drive_url: { type: String, default: '' },
    archived_at: { type: Date, default: null },
    archived_by: { type: Schema.Types.ObjectId, ref: 'User', default: null },
    created_by: { type: Schema.Types.ObjectId, ref: 'User', default: null },
    created_by_name: { type: String, default: '' },
    updated_by: { type: Schema.Types.ObjectId, ref: 'User', default: null },
  },
  { timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' }, collection: 'media_folders' }
);

// A folder's live sub-folders, by name.
mediaFolderSchema.index({ archived_at: 1, parent_id: 1, name: 1 });

export type MediaFolderDoc = InferSchemaType<typeof mediaFolderSchema> & { _id: Types.ObjectId; created_at: Date; updated_at: Date };

export const MediaFolderModel = model('MediaFolder', mediaFolderSchema);
