import { Schema, model, type Types } from 'mongoose';
import { CRM_LEAD_ENTITY_TYPES } from '@modules/crm/crm/crm.constants';

/** What a stored member is: a Duncit account, or a CRM lead of one kind. */
export const AUDIENCE_MEMBER_TYPES = ['USER', ...CRM_LEAD_ENTITY_TYPES] as const;
export type AudienceMemberType = (typeof AUDIENCE_MEMBER_TYPES)[number];

export interface IAudienceMember {
  _id: Types.ObjectId;
  list_id: Types.ObjectId;
  entity_type: AudienceMemberType;
  entity_id: Types.ObjectId;
  created_at: Date;
}

/**
 * Who a FIXED or GROWING list holds. A LIVE list stores nobody: its filters are
 * re-run on every read. Its own collection, because a list may hold every
 * account there is and a document may not.
 */
const audienceMemberSchema = new Schema<IAudienceMember>(
  {
    list_id: { type: Schema.Types.ObjectId, ref: 'AudienceList', required: true },
    entity_type: { type: String, enum: AUDIENCE_MEMBER_TYPES, required: true },
    entity_id: { type: Schema.Types.ObjectId, required: true },
  },
  { timestamps: { createdAt: 'created_at', updatedAt: false } }
);

// A member is in a list once, and "is this person in it?" is one index read.
audienceMemberSchema.index({ list_id: 1, entity_type: 1, entity_id: 1 }, { unique: true });
// A lead moved to another type is re-pointed wherever it is held.
audienceMemberSchema.index({ entity_type: 1, entity_id: 1 });

export const AudienceMemberModel = model<IAudienceMember>('AudienceMember', audienceMemberSchema);
