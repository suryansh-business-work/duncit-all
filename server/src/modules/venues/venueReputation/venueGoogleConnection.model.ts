import { Schema, model, type Document, type Types } from 'mongoose';

/**
 * A venue's link to its Google Business Profile. The owner signs in to Google
 * themselves; Duncit keeps only the sealed refresh token, which location is
 * mapped, and the aggregate rating Google last reported. Review texts are read
 * live from Google each time and never stored.
 */
export interface IVenueGoogleConnection extends Document<Types.ObjectId> {
  venue_id: Types.ObjectId;
  connected_by: Types.ObjectId;
  google_email: string;
  /** sealToken() output, never the plain token. */
  refresh_token: string;
  /** accounts/{id}, once a location is chosen. */
  account_name: string;
  /** locations/{id}, once a location is chosen. */
  location_name: string;
  location_title: string;
  place_id: string;
  location_verified: boolean;
  api_access: boolean;
  auth_expired: boolean;
  last_sync_at: Date | null;
  last_sync_error: string;
  google_rating: number | null;
  google_review_count: number | null;
  metrics_at: Date | null;
  created_at: Date;
  updated_at: Date;
}

const connectionSchema = new Schema<IVenueGoogleConnection>(
  {
    venue_id: { type: Schema.Types.ObjectId, ref: 'Venue', required: true },
    connected_by: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    google_email: { type: String, default: '' },
    refresh_token: { type: String, required: true },
    account_name: { type: String, default: '' },
    location_name: { type: String, default: '' },
    location_title: { type: String, default: '' },
    place_id: { type: String, default: '' },
    location_verified: { type: Boolean, default: false },
    api_access: { type: Boolean, default: true },
    auth_expired: { type: Boolean, default: false },
    last_sync_at: { type: Date, default: null },
    last_sync_error: { type: String, default: '' },
    google_rating: { type: Number, default: null },
    google_review_count: { type: Number, default: null },
    metrics_at: { type: Date, default: null },
  },
  { timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' }, collection: 'venue_google_connections' }
);

connectionSchema.index({ venue_id: 1 }, { unique: true, name: 'venue_google_connection_venue' });

export const VenueGoogleConnectionModel = model<IVenueGoogleConnection>('VenueGoogleConnection', connectionSchema);
