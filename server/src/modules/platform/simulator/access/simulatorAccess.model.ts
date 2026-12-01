import { Schema, model, type Document } from 'mongoose';
import { SIMULATOR_PERMISSIONS, type SimulatorPermission } from '../simulator.constants';

/**
 * Who was given which simulator permissions. A ROLE row replaces that role's
 * defaults; a USER row adds to whatever the person's roles already give them.
 */
export interface ISimulatorAccessGrant extends Document {
  subject_type: 'ROLE' | 'USER';
  /** A role key, or a user id. */
  subject: string;
  permissions: SimulatorPermission[];
  note: string;
  updated_by_id: string;
  created_at: Date;
  updated_at: Date;
}

const simulatorAccessGrantSchema = new Schema<ISimulatorAccessGrant>(
  {
    subject_type: { type: String, enum: ['ROLE', 'USER'], required: true },
    subject: { type: String, required: true, trim: true },
    permissions: { type: [String], enum: SIMULATOR_PERMISSIONS, default: [] },
    note: { type: String, default: '', trim: true, maxlength: 300 },
    updated_by_id: { type: String, default: '' },
  },
  { collection: 'simulator_access_grants', timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' } }
);

simulatorAccessGrantSchema.index({ subject_type: 1, subject: 1 }, { unique: true });

export const SimulatorAccessGrantModel = model<ISimulatorAccessGrant>('SimulatorAccessGrant', simulatorAccessGrantSchema);
