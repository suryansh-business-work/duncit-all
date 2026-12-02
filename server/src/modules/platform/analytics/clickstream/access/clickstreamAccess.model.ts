import { Schema, model, type Document } from 'mongoose';
import { CLICKSTREAM_PERMISSIONS, type ClickstreamPermission } from '../clickstream.permissions';

/**
 * Who was given which Clickstream permissions. A ROLE row replaces that role's
 * defaults; a USER row adds to what the person's roles already give them, and
 * may expire (a replay granted for one investigation ends with it).
 */
export interface IClickstreamAccessGrant extends Document {
  subject_type: 'ROLE' | 'USER';
  /** A role key, or a user id. */
  subject: string;
  permissions: ClickstreamPermission[];
  /** Why the grant exists — required for a person. */
  note: string;
  expires_at: Date | null;
  updated_by_id: string;
  created_at: Date;
  updated_at: Date;
}

const grantSchema = new Schema<IClickstreamAccessGrant>(
  {
    subject_type: { type: String, enum: ['ROLE', 'USER'], required: true },
    subject: { type: String, required: true, trim: true },
    permissions: { type: [String], enum: CLICKSTREAM_PERMISSIONS, default: [] },
    note: { type: String, default: '', trim: true, maxlength: 300 },
    expires_at: { type: Date, default: null },
    updated_by_id: { type: String, default: '' },
  },
  { collection: 'clickstream_access_grants', timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' } }
);

grantSchema.index({ subject_type: 1, subject: 1 }, { unique: true });

export const ClickstreamAccessGrantModel = model<IClickstreamAccessGrant>('ClickstreamAccessGrant', grantSchema);
