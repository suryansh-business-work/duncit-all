import { Schema, model, type Document, type Types } from 'mongoose';
import { VENUE_LIVE_DEFAULT_MODE, VENUE_LIVE_MODES, type VenueLiveMode } from './venueLive.constants';

/** How a venue's live camera pictures may travel. No row means the default. */
export interface IVenueLiveSettings extends Document<Types.ObjectId> {
  venue_id: Types.ObjectId;
  mode: VenueLiveMode;
  /** Who chose it: "Owner", "Duncit staff" or the manager device's name. */
  changed_by: string;
  updated_at: Date;
}

const settingsSchema = new Schema<IVenueLiveSettings>(
  {
    venue_id: { type: Schema.Types.ObjectId, ref: 'Venue', required: true },
    mode: { type: String, enum: VENUE_LIVE_MODES, default: VENUE_LIVE_DEFAULT_MODE },
    changed_by: { type: String, default: '' },
  },
  { timestamps: { createdAt: false, updatedAt: 'updated_at' }, collection: 'venue_live_settings' }
);

settingsSchema.index({ venue_id: 1 }, { unique: true, name: 'venue_live_settings_venue' });

export const VenueLiveSettingsModel = model<IVenueLiveSettings>('VenueLiveSettings', settingsSchema);
