import { Schema, model, type Document } from 'mongoose';
import { WA_COMM_PROVIDERS, WA_COMM_SOURCES, type WaCommProvider, type WaCommSource } from './waCommunication.model';

/**
 * Every change made to a WhatsApp group from Duncit, whoever made it and
 * whether WhatsApp took it: the record behind "how many groups were created,
 * renamed, had people added". Messages are in wa_communications; this is the
 * administration.
 */

export const WA_GROUP_ACTIONS = [
  'CREATED',
  'MEMBERS_ADDED',
  'MEMBERS_REMOVED',
  'ADMINS_PROMOTED',
  'ADMINS_DEMOTED',
  'RENAMED',
  'DESCRIBED',
  'PICTURE_SET',
  'INVITE_RESET',
] as const;
export type WaGroupAction = (typeof WA_GROUP_ACTIONS)[number];

export interface IWaGroupAction extends Document {
  action: WaGroupAction;
  provider: WaCommProvider;
  account_key: string;
  account_phone: string;
  group_jid: string;
  group_name: string;
  /** How many people the action named (added, removed, made admin). */
  people_count: number;
  source: WaCommSource;
  initiated_by_id: string;
  initiated_by_name: string;
  ok: boolean;
  error: string;
  created_at: Date;
}

const text = { type: String, default: '' };

const waGroupActionSchema = new Schema<IWaGroupAction>(
  {
    action: { type: String, enum: WA_GROUP_ACTIONS, required: true },
    provider: { type: String, enum: WA_COMM_PROVIDERS, default: 'OPENWA' },
    account_key: text,
    account_phone: text,
    group_jid: text,
    group_name: text,
    people_count: { type: Number, default: 0 },
    source: { type: String, enum: WA_COMM_SOURCES, required: true },
    initiated_by_id: text,
    initiated_by_name: text,
    ok: { type: Boolean, required: true },
    error: text,
  },
  { collection: 'wa_group_actions', timestamps: { createdAt: 'created_at', updatedAt: false } }
);

waGroupActionSchema.index({ created_at: -1 });
waGroupActionSchema.index({ action: 1, created_at: -1 });
waGroupActionSchema.index({ group_jid: 1, created_at: -1 });

export const WaGroupActionModel = model<IWaGroupAction>('WaGroupAction', waGroupActionSchema);
