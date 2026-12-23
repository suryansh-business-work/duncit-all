import { Schema, model, type Document, type Types } from 'mongoose';
import { REPLY_STYLES, type ReplyStyle } from './reputation.constants';

/** A venue's reputation settings. No row means every default. */
export interface IVenueReputationSettings extends Document<Types.ObjectId> {
  venue_id: Types.ObjectId;
  /** The Google place the review link opens; typed by the owner or taken from the connected location. */
  google_place_id: string;
  /** The venue's own switch for AI help. Off, every screen still works by hand. */
  ai_enabled: boolean;
  /** A few words on how the venue speaks, for AI drafts only. */
  brand_voice: string;
  reply_style: ReplyStyle;
  /** Open a complaint for low Duncit feedback and tell the venue. */
  complaints_enabled: boolean;
  /** The last AI improvement suggestions, kept until the feedback behind them changes. */
  ai_insight: { input_hash: string; text: string; at: Date } | null;
  changed_by: string;
  updated_at: Date;
}

const settingsSchema = new Schema<IVenueReputationSettings>(
  {
    venue_id: { type: Schema.Types.ObjectId, ref: 'Venue', required: true },
    google_place_id: { type: String, default: '', trim: true, maxlength: 200 },
    ai_enabled: { type: Boolean, default: true },
    brand_voice: { type: String, default: '', trim: true, maxlength: 300 },
    reply_style: { type: String, enum: REPLY_STYLES, default: 'FRIENDLY' },
    complaints_enabled: { type: Boolean, default: true },
    ai_insight: { type: Schema.Types.Mixed, default: null },
    changed_by: { type: String, default: '' },
  },
  { timestamps: { createdAt: false, updatedAt: 'updated_at' }, collection: 'venue_reputation_settings' }
);

settingsSchema.index({ venue_id: 1 }, { unique: true, name: 'venue_reputation_settings_venue' });

export const VenueReputationSettingsModel = model<IVenueReputationSettings>('VenueReputationSettings', settingsSchema);
