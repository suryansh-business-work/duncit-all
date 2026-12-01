import { Schema, model, type Types } from 'mongoose';
import { ASK_DUNCIT_ROLE_KEYS, ASK_DUNCIT_SURFACES, type AskDuncitRoleKey, type AskDuncitSurface } from '../askDuncit.constants';

/**
 * A piece of custom prompt context an operator wrote: text added to the
 * assistant's instructions for some roles, people, apps or pages, for as long
 * as it is switched on and inside its dates.
 */
export interface IAskDuncitContextBlock {
  _id: Types.ObjectId;
  title: string;
  body: string;
  enabled: boolean;
  /** Higher goes first, and is kept longest when the context is full. */
  priority: number;
  /** Empty = every role. */
  audience_roles: AskDuncitRoleKey[];
  /** Empty = everyone in the audience; otherwise only these accounts. */
  user_ids: string[];
  /** Empty = both apps. */
  surfaces: AskDuncitSurface[];
  /** Only while the person is on this kind of page (POD, CLUB …); empty = anywhere. */
  entity_types: string[];
  starts_at: Date | null;
  ends_at: Date | null;
  used: number;
  created_by: string | null;
  updated_by: string | null;
  created_at: Date;
  updated_at: Date;
}

const blockSchema = new Schema<IAskDuncitContextBlock>(
  {
    title: { type: String, required: true },
    body: { type: String, required: true },
    enabled: { type: Boolean, default: true },
    priority: { type: Number, default: 0 },
    audience_roles: { type: [String], enum: ASK_DUNCIT_ROLE_KEYS, default: [] },
    user_ids: { type: [String], default: [] },
    surfaces: { type: [String], enum: ASK_DUNCIT_SURFACES, default: [] },
    entity_types: { type: [String], default: [] },
    starts_at: { type: Date, default: null },
    ends_at: { type: Date, default: null },
    used: { type: Number, default: 0 },
    created_by: { type: String, default: null },
    updated_by: { type: String, default: null },
  },
  { timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' } }
);

blockSchema.index({ enabled: 1, priority: -1 });
blockSchema.index({ updated_at: -1 });

export const AskDuncitContextBlockModel = model<IAskDuncitContextBlock>('AskDuncitContextBlock', blockSchema);
