import { Schema, model, type Types } from 'mongoose';
import { AUDIENCE_MEMBER_TYPES, type AudienceMemberType } from '../audienceMember.model';
import { FOUND_KINDS, FOUND_SOURCES, FOUND_VIA, type FoundContact } from './contactMap.types';

/** One contact of a list's member that was found in another record. What a list page shows; a send looks again for itself. */
export interface AudienceContact extends Omit<FoundContact, 'source_id'> {
  list_id: Types.ObjectId;
  entity_type: AudienceMemberType;
  entity_id: Types.ObjectId;
  /** The member's own name. */
  name: string;
  source_id: Types.ObjectId;
  /** When it was first found, and when it was last seen to be so. */
  found_at: Date;
  checked_at: Date;
}

const text = { type: String, default: '' };

const schema = new Schema<AudienceContact>(
  {
    list_id: { type: Schema.Types.ObjectId, ref: 'AudienceList', required: true },
    entity_type: { type: String, enum: AUDIENCE_MEMBER_TYPES, required: true },
    // References when they are an account, so a deleted account's rows go with it.
    entity_id: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    source_id: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    name: text,
    found: { type: String, enum: FOUND_KINDS, required: true },
    value: { type: String, required: true },
    via: { type: String, enum: FOUND_VIA, required: true },
    source: { type: String, enum: FOUND_SOURCES, required: true },
    source_name: text,
    found_at: { type: Date, required: true },
    checked_at: { type: Date, required: true },
  },
  { collection: 'audience_contacts' }
);

// One contact of a kind per member, and "what was found for this page of members?" is one index read.
schema.index({ list_id: 1, entity_type: 1, entity_id: 1, found: 1 }, { unique: true });
schema.index({ list_id: 1, found_at: -1 });

export type AudienceContactDoc = AudienceContact & { _id: Types.ObjectId };
export const AudienceContactModel = model<AudienceContact>('AudienceContact', schema);
