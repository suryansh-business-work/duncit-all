import { Schema, model, type InferSchemaType, type Types } from 'mongoose';
import { replyOptionsSchema } from './social.reply.options';
import {
  SOCIAL_AI_PAUSES,
  SOCIAL_AI_STATUSES,
  SOCIAL_CHAT_EMOTIONS,
  SOCIAL_CHAT_LABELS,
  SOCIAL_CHAT_LEAD_TYPES,
  SOCIAL_CHAT_MOODS,
  SOCIAL_CHAT_TRENDS,
  SOCIAL_INBOX_STATUSES,
  SOCIAL_MESSAGE_DIRECTIONS,
  SOCIAL_MESSAGE_STATUSES,
  SOCIAL_PLATFORMS,
  SOCIAL_SENTIMENTS,
  SOCIAL_SEVERITIES,
} from './social.types';

const timestamps = { createdAt: 'created_at', updatedAt: 'updated_at' } as const;

/**
 * A direct-message conversation between one connected account (an Instagram
 * professional account or a Facebook Page) and one person, worked in the
 * Inbox the way a comment is: an AI read, a status, an assignee.
 *
 * `last_inbound_at` is the person's last message — what Meta's messaging
 * window is measured from (social.window.ts); it is never moved by our own
 * replies. `opted_out` is set when the person sends a stop keyword, and no
 * automation writes to them again.
 */
const participantSchema = new Schema(
  {
    /** Instagram-scoped id (IGSID) or Page-scoped id (PSID). */
    external_id: { type: String, required: true },
    username: { type: String, default: '' },
    name: { type: String, default: '' },
    avatar_url: { type: String, default: '' },
    /** When the network was last asked for the person's profile (social.chat.profile.ts); null when it never was. */
    profile_checked_at: { type: Date, default: null },
  },
  { _id: false }
);

/** The CRM or WhatsApp lead this person is, and who said so (social.chat.leads.ts). */
const leadMapSchema = new Schema(
  {
    type: { type: String, enum: SOCIAL_CHAT_LEAD_TYPES, required: true },
    id: { type: Schema.Types.ObjectId, required: true },
    /** Matched on the handle, phone or email rather than by a person. */
    auto: { type: Boolean, default: false },
    by_user_id: { type: String, default: '' },
    by_name: { type: String, default: '' },
    at: { type: Date, required: true },
  },
  { _id: false }
);

/** Whether the AI answers this chat by itself, and where it stands (social.aiReply.ts). */
const aiReplySchema = new Schema(
  {
    enabled: { type: Boolean, default: false },
    by_user_id: { type: String, default: '' },
    by_name: { type: String, default: '' },
    at: { type: Date, default: null },
    /** When an answer to the person's last message is due; null when none is. */
    due_at: { type: Date, default: null },
    /** The network's id of the message being answered: one answer a message. */
    trigger_id: { type: String, default: '' },
    attempts: { type: Number, default: 0 },
    paused_at: { type: Date, default: null },
    pause_reason: { type: String, enum: [...SOCIAL_AI_PAUSES, null], default: null },
    /** The last message of theirs a follow-up was sent for: one follow-up a lull. */
    followed_up_for: { type: Date, default: null },
    /** What the marketer who switched it on chose to answer by; null goes by the chat and the team's language. */
    options: { type: replyOptionsSchema, default: null },
  },
  { _id: false }
);

const sentimentPointSchema = new Schema({ score: { type: Number, required: true }, at: { type: Date, required: true } }, { _id: false });

/** The AI's read of how the person feels (social.chat.sentiment.ts), and the scores before it. */
const sentimentSchema = new Schema(
  {
    score: { type: Number, required: true },
    mood: { type: String, enum: SOCIAL_CHAT_MOODS, required: true },
    trend: { type: String, enum: SOCIAL_CHAT_TRENDS, required: true },
    urgency: { type: String, enum: SOCIAL_SEVERITIES, required: true },
    emotions: { type: [{ type: String, enum: SOCIAL_CHAT_EMOTIONS }], default: [] },
    reason: { type: String, default: '' },
    advice: { type: [String], default: [] },
    read_at: { type: Date, required: true },
    history: { type: [sentimentPointSchema], default: [] },
  },
  { _id: false }
);

const conversationSchema = new Schema(
  {
    account_id: { type: String, required: true, index: true },
    platform: { type: String, enum: SOCIAL_PLATFORMS, required: true },
    participant: { type: participantSchema, required: true },
    /** The network's own conversation id when it names one (backfill); '' for one first seen on a webhook. */
    external_thread_id: { type: String, default: '' },
    last_message_at: { type: Date, default: null, index: true },
    last_inbound_at: { type: Date, default: null },
    last_message_text: { type: String, default: '' },
    unread_count: { type: Number, default: 0 },
    status: { type: String, enum: SOCIAL_INBOX_STATUSES, default: 'OPEN', index: true },
    assigned_user_id: { type: Schema.Types.ObjectId, ref: 'User', default: null, index: true },
    ai_status: { type: String, enum: SOCIAL_AI_STATUSES, default: 'PENDING', index: true },
    ai_sentiment: { type: String, enum: [...SOCIAL_SENTIMENTS, null], default: null },
    ai_severity: { type: String, enum: [...SOCIAL_SEVERITIES, null], default: null },
    ai_reason: { type: String, default: '' },
    // The chat's score (0-100: how much it is worth acting on) and what it is, read by the AI (social.chat.score.ts).
    chat_score: { type: Number, default: null, index: true },
    chat_label: { type: String, enum: [...SOCIAL_CHAT_LABELS, null], default: null },
    chat_score_reason: { type: String, default: '' },
    chat_scored_at: { type: Date, default: null },
    // Emails and phone keys the person wrote in the chat: what a CRM lead or a user is matched on (social.chat.match.ts).
    contact_emails: { type: [String], default: [], index: true },
    contact_phones: { type: [String], default: [], index: true },
    opted_out: { type: Boolean, default: false },
    /** The Instagram Leads / Marketing lead this person was matched to, when one was. */
    ig_lead_id: { type: Schema.Types.ObjectId, ref: 'IgLead', default: null },
    marketing_lead_id: { type: Schema.Types.ObjectId, ref: 'MarketingLead', default: null },
    lead_map: { type: leadMapSchema, default: null },
    /** When a lead was last looked for by itself (social.chat.care.ts). */
    lead_checked_at: { type: Date, default: null },
    /** A person removed the mapping: it is not matched by itself again. */
    lead_map_off: { type: Boolean, default: false },
    ai_reply: { type: aiReplySchema, default: () => ({}) },
    sentiment: { type: sentimentSchema, default: null },
    // Set while a reply is going out, so a double press cannot send it twice.
    reply_lock_at: { type: Date, default: null },
  },
  { timestamps }
);
// One conversation per person per account, however the first message arrived.
conversationSchema.index({ account_id: 1, 'participant.external_id': 1 }, { unique: true });
conversationSchema.index({ 'lead_map.type': 1, 'lead_map.id': 1 }, { partialFilterExpression: { 'lead_map.type': { $exists: true } } });
conversationSchema.index({ 'ai_reply.due_at': 1 });
conversationSchema.index({ 'ai_reply.paused_at': -1 });

const attachmentSchema = new Schema(
  { type: { type: String, default: '' }, url: { type: String, default: '' }, name: { type: String, default: '' } },
  { _id: false }
);

/** A link of ours in a message we sent: what was typed, and the short link it went out as. */
const linkSchema = new Schema(
  { url: { type: String, required: true }, short_url: { type: String, required: true }, short_link_id: { type: String, required: true } },
  { _id: false }
);

const locationSchema = new Schema(
  { latitude: { type: Number, required: true }, longitude: { type: Number, required: true }, label: { type: String, default: '' } },
  { _id: false }
);

/**
 * One message in a conversation. `external_id` is the network's message id
 * (`mid`): the same message arriving by webhook, by backfill and as the echo
 * of our own send is stored once.
 */
const messageSchema = new Schema(
  {
    conversation_id: { type: String, required: true, index: true },
    account_id: { type: String, required: true },
    external_id: { type: String, default: '' },
    direction: { type: String, enum: SOCIAL_MESSAGE_DIRECTIONS, required: true },
    text: { type: String, default: '' },
    attachments: { type: [attachmentSchema], default: [] },
    sent_at: { type: Date, required: true },
    status: { type: String, enum: SOCIAL_MESSAGE_STATUSES, required: true },
    error: { type: String, default: '' },
    /** Who sent an outbound message: a person, or an automation rule. */
    sent_by_user_id: { type: String, default: '' },
    sent_by_name: { type: String, default: '' },
    automation_rule_id: { type: String, default: '' },
    /** HUMAN_AGENT when it went out on Meta's human agent tag (24 h – 7 days). */
    tag: { type: String, default: '' },
    /** The tracked links in it (social.chat.links.ts). */
    links: { type: [linkSchema], default: [] },
    /** A place sent as a map link. */
    location: { type: locationSchema, default: null },
    /** When our copy was deleted on the network, and by whom; the row stays for the record. */
    deleted_at: { type: Date, default: null },
    deleted_by: { type: String, default: '' },
  },
  { timestamps }
);
messageSchema.index({ conversation_id: 1, sent_at: 1 });
// The bell reads what people wrote lately, whoever wrote it (alerts/alert.sources.ts).
messageSchema.index({ direction: 1, created_at: -1 });
messageSchema.index(
  { account_id: 1, external_id: 1 },
  { unique: true, partialFilterExpression: { external_id: { $type: 'string', $gt: '' } } }
);

export type SocialConversationDoc = InferSchemaType<typeof conversationSchema> & { _id: Types.ObjectId };
export type SocialMessageDoc = InferSchemaType<typeof messageSchema> & { _id: Types.ObjectId };

export const SocialConversationModel = model('SocialConversation', conversationSchema);
export const SocialMessageModel = model('SocialMessage', messageSchema);
