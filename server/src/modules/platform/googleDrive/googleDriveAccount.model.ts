import { Schema, model, type Types } from 'mongoose';

/**
 * A Google account connected to the Drive manager with "Connect with Google"
 * (the full Drive scope). Drive is then read and organised AS that person, so
 * everything they can open in Google Drive — My Drive, Shared with me and their
 * Shared Drives — is open to the Drive tools, Reel Studio and the Media Library.
 * Google still decides every access: nothing the person cannot open is reached.
 *
 * At most one account is the default: the one every Drive call signs in as.
 * With none, Drive falls back to the service account in Tech › Environment, so
 * a server that never connects an account behaves exactly as before.
 *
 * The refresh token is sealed at rest (AES-256-GCM, social.tokens) and never
 * selected unless a token is being refreshed. One record per address;
 * connecting the same address again replaces its token (a reconnect).
 */

export interface IGoogleDriveAccount {
  _id: Types.ObjectId;
  email: string;
  google_sub: string;
  refresh_token: string;
  scopes: string[];
  is_default: boolean;
  /** Why the last token refresh failed; '' while the account works. */
  last_error: string;
  last_error_at: Date | null;
  connected_by: Types.ObjectId | null;
  created_at: Date;
  updated_at: Date;
}

const googleDriveAccountSchema = new Schema<IGoogleDriveAccount>(
  {
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    google_sub: { type: String, default: '' },
    refresh_token: { type: String, required: true, select: false },
    scopes: { type: [String], default: [] },
    is_default: { type: Boolean, default: false, index: true },
    last_error: { type: String, default: '' },
    last_error_at: { type: Date, default: null },
    connected_by: { type: Schema.Types.ObjectId, ref: 'User', default: null },
  },
  { timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' } }
);

export const GoogleDriveAccountModel = model<IGoogleDriveAccount>('GoogleDriveAccount', googleDriveAccountSchema, 'google_drive_accounts');
