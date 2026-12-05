import { Schema, model, models, type InferSchemaType, type Model, type Types } from 'mongoose';
import { WHATSAPP_PROVIDERS } from '../automation.model';

/**
 * WhatsApp bots — the state and the log the Agents portal reads.
 *
 * A CHAT STATE is one person at one number. It remembers when a person (not the
 * bot) last wrote there and any pause a handover asked for, so every bot on that
 * number can tell whether it should stay quiet. A BOT EVENT is one thing that
 * happened: a message routed or ignored (and why), a reply sent or refused, a
 * takeover. Events are kept 180 days, the same as the AiSensy call logs.
 */

export const BOT_EVENT_RETENTION_DAYS = 180;

export const BOT_EVENT_TYPES = [
  'ROUTED',
  'IGNORED',
  'SENT',
  'SEND_FAILED',
  'TAKEOVER',
  'RELEASED',
] as const;
export type BotEventType = (typeof BOT_EVENT_TYPES)[number];

/** Why an incoming message started nothing — the reason the log shows. */
export const BOT_IGNORE_REASONS = [
  'NO_MATCHING_BOT',
  'TEST_MODE',
  'TAKEN_OVER',
  'OPT_OUT_KEYWORD',
  'GROUP_OR_STATUS',
  'NO_TEXT',
  'UNKNOWN_SENDER',
] as const;
export type BotIgnoreReason = (typeof BOT_IGNORE_REASONS)[number];

const chatStateSchema = new Schema(
  {
    provider: { type: String, enum: WHATSAPP_PROVIDERS, required: true },
    account_key: { type: String, required: true },
    contact_key: { type: String, required: true },
    /** The last message a person — not a bot — sent in this chat from the number. */
    human_at: { type: Date, default: null },
    /** A handover step or a person in the Agents portal paused the bots here until then. */
    paused_until: { type: Date, default: null },
    pause_reason: { type: String, default: '' },
    /** The last message a bot sent here; tells a bot's own echo from a person's message. */
    bot_at: { type: Date, default: null },
  },
  { timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' }, collection: 'whatsapp_bot_chats' }
);
chatStateSchema.index({ provider: 1, account_key: 1, contact_key: 1 }, { unique: true });

export type BotChatStateDoc = InferSchemaType<typeof chatStateSchema> & { _id: Types.ObjectId };
export const BotChatStateModel: Model<BotChatStateDoc> =
  (models.WhatsappBotChat as Model<BotChatStateDoc> | undefined) ?? model<BotChatStateDoc>('WhatsappBotChat', chatStateSchema);

const botEventSchema = new Schema(
  {
    provider: { type: String, enum: WHATSAPP_PROVIDERS, required: true },
    account_key: { type: String, default: '' },
    contact_key: { type: String, default: '' },
    type: { type: String, enum: BOT_EVENT_TYPES, required: true },
    reason: { type: String, default: '' },
    flow_id: { type: String, default: '' },
    flow_name: { type: String, default: '' },
    run_id: { type: String, default: '' },
    /** What came in or went out, cut to 300 characters. */
    text: { type: String, default: '' },
    detail: { type: String, default: '' },
  },
  { timestamps: { createdAt: 'created_at', updatedAt: false }, collection: 'whatsapp_bot_events' }
);
botEventSchema.index({ created_at: 1 }, { expireAfterSeconds: BOT_EVENT_RETENTION_DAYS * 24 * 60 * 60 });
botEventSchema.index({ provider: 1, account_key: 1, created_at: -1 });
botEventSchema.index({ flow_id: 1, created_at: -1 });

export type BotEventDoc = InferSchemaType<typeof botEventSchema> & { _id: Types.ObjectId; created_at: Date };
export const BotEventModel: Model<BotEventDoc> =
  (models.WhatsappBotEvent as Model<BotEventDoc> | undefined) ?? model<BotEventDoc>('WhatsappBotEvent', botEventSchema);
